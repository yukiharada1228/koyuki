import * as v from 'valibot';
import { ok, err, type Result, type Receipt, type Execution, type EventEnvelope } from 'koyuki';
import { ActorSchema, ExpenseSchema, RequestSchema, withdrawExpense, type Actor, type Expense, type Request, type Change, type Loaded, type ApprovalPolicy } from './domain.js';
import { createExpenseApp, submission, approval, financeApproval, withdrawal, selectExpenseOperation, expenseOperations, type ExpenseRepository, type StorageError } from './application.js';
function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
function success<T, E>(result: Result<T, E>): T { check(result.ok, `Expected success: ${JSON.stringify(result)}`); return result.value; }
const actor = (id: string) => v.parse(ActorSchema, { id });
const employee = actor('employee'), manager = actor('manager'), finance = actor('finance');
const draft = (amount = 50000, owner = 'employee') => v.parse(ExpenseSchema, { kind: 'draft', id: 'expense', owner, manager: 'manager', amount, purpose: 'travel', version: 1 });
const request = (version: number, requestId = 'r1', reason = '  corrected amount  ') => v.parse(RequestSchema, { id: 'expense', expectedVersion: version, requestId, reason });
const policy: ApprovalPolicy = { kind: 'manager-and-finance', threshold: 50000, financeApprover: finance.id };
class MemoryRepository implements ExpenseRepository {
  state: Expense;
  read(): Expense { return structuredClone(this.state); }
  saves = 0;
  events: readonly EventEnvelope[] = [];
  actors: string[] = [];
  receipts = new Map<string, Expense>();
  constructor(initial: Expense) { this.state = structuredClone(initial); }
  key(operation: string, req: Request, who: Actor) { return `${operation}/${req.requestId}/${who.id}`; }
  async load(req: Request, who: Actor): Promise<Result<Loaded, StorageError>> {
    await Promise.resolve();
    this.actors.push(who.id);
    if (req.id !== this.state.id) return err('Missing');
    if (req.expectedVersion !== this.state.version) return err('Conflict');
    return ok({ expense: structuredClone(this.state), actor: who, request: req });
  }
  async lookup(operation: string, req: Request, who: Actor): Promise<Result<Receipt<Expense>, StorageError>> {
    const found = this.receipts.get(this.key(operation, req, who));
    return ok(found ? { kind: 'found', value: structuredClone(found) } : { kind: 'missing' });
  }
  async save(operation: string, change: Change, req: Request, who: Actor, events: readonly EventEnvelope[]): Promise<Result<Execution<Expense>, StorageError>> {
    if (change.expectedVersion !== this.state.version) return err('Conflict');
    this.state = v.parse(ExpenseSchema, structuredClone(change.next));
    this.receipts.set(this.key(operation, req, who), structuredClone(this.state));
    this.saves++; this.events = structuredClone(events); this.actors.push(who.id);
    return ok({ kind: 'committed', value: structuredClone(this.state) });
  }
}
for (const amount of [49999, 50000, 50001]) {
  const repository = new MemoryRepository(draft(amount));
  success(await createExpenseApp(repository, employee, policy).execute(submission, request(1)));
  check(repository.state.kind === 'submitted', 'submission state');
  check(repository.state.route.kind === (amount < 50000 ? 'manager-only' : 'manager-and-finance'), 'threshold route');
  success(await createExpenseApp(repository, manager, { kind: 'manager-only' }).execute(approval, request(2, 'manager')));
  if (amount < 50000) check(repository.read().kind === 'approved', 'below threshold final approval');
  else {
    check(repository.read().kind === 'manager-approved', 'changed policy must retain finance gate');
    const denied = await createExpenseApp(repository, manager).execute(financeApproval, request(3, 'not-finance'));
    check(!denied.ok && denied.error === 'Forbidden', 'manager cannot bypass finance');
    success(await createExpenseApp(repository, finance).execute(financeApproval, request(3, 'finance')));
    check(repository.read().kind === 'approved', 'finance approval');
  }
}
const submitted = v.parse(ExpenseSchema, { ...draft(), kind: 'submitted', route: { kind: 'manager-and-finance', financeApprover: finance.id } });
const managerApproved = v.parse(ExpenseSchema, { ...draft(), kind: 'manager-approved', managerApprovedBy: manager.id, financeApprover: finance.id });
for (const initial of [submitted, managerApproved]) {
  const before = structuredClone(initial);
  const changed = success(withdrawExpense.run({ expense: initial, actor: employee, request: request(1) }));
  check(JSON.stringify(initial) === JSON.stringify(before), 'withdrawal does not mutate input');
  check(changed.next.kind === 'withdrawn', 'withdrawal state');
  check(changed.next.version === 2 && changed.next.withdrawnBy === employee.id && changed.next.withdrawalReason === 'corrected amount', 'withdraw metadata');
  check(JSON.stringify(changed.next.previous) === JSON.stringify(before), 'complete snapshot');
  check(changed.next.previous !== initial, 'independent snapshot root');
  check(v.safeParse(ExpenseSchema, changed.next).success, 'schema accepts allowed previous');
  if (initial.kind === 'submitted' && changed.next.previous.kind === 'submitted') {
    check(changed.next.previous.route !== initial.route, 'independent nested route');
    initial.route = { kind: 'manager-only' };
    check(changed.next.previous.route.kind === 'manager-and-finance', 'nested mutation cannot change snapshot');
  }
  check(JSON.stringify(before) === JSON.stringify(changed.next.previous), 'input changes cannot alter snapshot');
  const denied = withdrawExpense.run({ expense: before, actor: manager, request: request(1) });
  check(!denied.ok && denied.error === 'Forbidden', 'non-owner rejected');
  const blank = success(withdrawExpense.run({ expense: before, actor: employee, request: request(1, 'blank', '  ') }));
  check(blank.next.kind === 'withdrawn' && blank.next.withdrawalReason === '', 'blank reason accepted and trimmed');
  const omitted = v.parse(RequestSchema, { id: before.id, expectedVersion: 1, requestId: 'omitted' });
  const noReason = success(withdrawExpense.run({ expense: before, actor: employee, request: omitted }));
  check(noReason.next.kind === 'withdrawn' && noReason.next.withdrawalReason === '', 'omitted reason accepted');
  for (const forbidden of [draft(), v.parse(ExpenseSchema, { ...draft(), kind: 'returned', returnedBy: manager.id, reason: 'fix' }), v.parse(ExpenseSchema, { ...draft(), kind: 'approved', approvedBy: manager.id, approval: { kind: 'manager-only' } }), changed.next]) {
    const rejected = withdrawExpense.run({ expense: forbidden, actor: employee, request: request(forbidden.version) });
    check(!rejected.ok && rejected.error === 'InvalidState', `reject ${forbidden.kind}`);
    check(!v.safeParse(ExpenseSchema, { ...changed.next, previous: forbidden }).success, `schema rejects previous ${forbidden.kind}`);
  }
}
const staleVersion = success(withdrawExpense.run({ expense: { ...managerApproved, version: 8 }, actor: employee, request: request(1) }));
check(staleVersion.next.version === 9, 'version increases from stored state');
const exhausted = withdrawExpense.run({ expense: { ...managerApproved, version: Number.MAX_SAFE_INTEGER }, actor: employee, request: request(1) });
check(!exhausted.ok && exhausted.error === 'InvalidState', 'version overflow rejected');
check(selectExpenseOperation('withdraw') === withdrawal && expenseOperations.withdraw.operation === withdrawal, 'single operation table');
check(selectExpenseOperation('unknown') === undefined, 'unknown HTTP action');
const repoA = new MemoryRepository(v.parse(ExpenseSchema, { ...submitted, owner: 'alice' }));
const repoB = new MemoryRepository(v.parse(ExpenseSchema, { ...managerApproved, owner: 'bob' }));
const appA = createExpenseApp(repoA, actor('alice'));
const appB = createExpenseApp(repoB, actor('bob'));
const [a, b] = await Promise.all([appA.executeDetailed(withdrawal, request(1)), appB.executeDetailed(withdrawal, request(1))]);
for (const detail of [a, b]) { success(detail.result); check(JSON.stringify(detail).includes('withdraw'), 'workflow trace'); }
check(repoA.state.kind === 'withdrawn' && repoA.state.withdrawnBy === 'alice', 'scope A');
check(repoB.state.kind === 'withdrawn' && repoB.state.withdrawnBy === 'bob', 'scope B');
check(repoA.actors.every(id => id === 'alice') && repoB.actors.every(id => id === 'bob'), 'no actor mixing');
check(repoA.saves === 1 && repoB.saves === 1 && repoA.events.length === 1 && repoB.events.length === 1, 'save and event hooks');
const replay = success(await appA.execute(withdrawal, request(1)));
check(replay.kind === 'replayed' && repoA.saves === 1, 'replay uses receipt without second save');
console.log('PASS: threshold routes, persisted finance gate, withdrawal rules/snapshot, shared table, concurrent Provider scopes, events, replay');

// Compile-time contract: previous only accepts the two withdrawable variants.
type Previous = Extract<Expense, { kind: 'withdrawn' }>['previous'];
function onlyWithdrawable(previous: Previous) { return previous.kind; }
if (false) {
  // @ts-expect-error draft cannot be a withdrawal previous state
  onlyWithdrawable({ ...draft(), kind: 'draft' });
  // @ts-expect-error returned cannot be a withdrawal previous state
  onlyWithdrawable({ ...draft(), kind: 'returned', returnedBy: manager.id, reason: 'fix' });
  // @ts-expect-error approved cannot be a withdrawal previous state
  onlyWithdrawable({ ...draft(), kind: 'approved', approvedBy: manager.id, approval: { kind: 'manager-only' } });
  // @ts-expect-error withdrawn cannot be a withdrawal previous state
  onlyWithdrawable({ ...draft(), kind: 'withdrawn', previous: submitted, withdrawnBy: employee.id, withdrawalReason: '' });
}
