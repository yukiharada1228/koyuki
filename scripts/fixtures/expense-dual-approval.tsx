import * as v from 'valibot';
import { createApplicationTemplate, defineOperation, ok, err, type Result, type Receipt, type Execution, type EventEnvelope } from 'koyuki';
import { Actors, Expenses, ExpenseBusiness, submission, approval, financeApproval, sendBack, type ExpenseRepository, type StorageError } from './application.js';
import { ActorSchema, ApprovalPolicySchema, ExpenseSchema, RequestSchema, submitExpense, type Actor, type ApprovalPolicy, type Expense, type Request, type Loaded, type Change, type ManagerApproved } from './domain.js';
function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const actor = (id: string) => v.parse(ActorSchema, { id });
const request = (id: string, requestId: string, expectedVersion: number, reason = '') => v.parse(RequestSchema, { id, requestId, expectedVersion, reason });
const dual = v.parse(ApprovalPolicySchema, { kind: 'manager-and-finance', threshold: 100000, financeApprover: 'finance' });
const single: ApprovalPolicy = { kind: 'manager-only' };
function draft(id: string, amount: number): Expense {
  return v.parse(ExpenseSchema, { id, owner: 'alice', manager: 'boss', amount, purpose: 'Travel', kind: 'draft', version: 1 });
}
class MemoryExpenses implements ExpenseRepository {
  readonly rows = new Map<string, Expense>();
  readonly receipts = new Map<string, { operation: string; fingerprint: string; value: Expense }>();
  reads = 0; lookups = 0; writes = 0;
  constructor(...expenses: Expense[]) { for (const expense of expenses) this.rows.set(expense.id, expense); }
  async load(input: Request, actor: Actor): Promise<Result<Loaded, StorageError>> {
    this.reads++; const expense = this.rows.get(input.id);
    return !expense ? err('Missing') : expense.version !== input.expectedVersion ? err('Conflict') : ok({ expense, actor, request: input });
  }
  async lookup(operation: string, input: Request, actor: Actor): Promise<Result<Receipt<Expense>, StorageError>> {
    this.lookups++; const receipt = this.receipts.get(`${actor.id}:${input.requestId}`);
    if (!receipt) return ok({ kind: 'missing' });
    if (receipt.operation !== operation || receipt.fingerprint !== JSON.stringify(input)) return err('IdempotencyConflict');
    return ok({ kind: 'found', value: structuredClone(receipt.value) });
  }
  async save(operation: string, change: Change, input: Request, actor: Actor, _events: readonly EventEnvelope[]): Promise<Result<Execution<Expense>, StorageError>> {
    if (this.rows.get(input.id)?.version !== change.expectedVersion) return err('Conflict');
    this.rows.set(input.id, structuredClone(change.next)); this.writes++;
    this.receipts.set(`${actor.id}:${input.requestId}`, { operation, fingerprint: JSON.stringify(input), value: structuredClone(change.next) });
    return ok({ kind: 'committed', value: change.next });
  }
}
// A reusable business component. Departments vary only props; the operation
// declarations, custom persistence Hook and runtime are shared unchanged.
function DepartmentExpenses({ repository, policy }: { repository: ExpenseRepository; policy: ApprovalPolicy }) {
  return <Expenses.Provider value={repository}><ExpenseBusiness policy={policy} /></Expenses.Provider>;
}
function department(repository: ExpenseRepository, policy: ApprovalPolicy) {
  const template = createApplicationTemplate(<DepartmentExpenses repository={repository} policy={policy} />);
  return (id: string) => template.scope(children => <Actors.Provider value={actor(id)}>{children}</Actors.Provider>);
}
const firstDepartment = new MemoryExpenses(draft('department', 100000));
const secondDepartment = new MemoryExpenses(draft('department', 100000));
const separateDepartments = await Promise.all([
  department(firstDepartment, dual)('alice').execute(submission, request('department', 'same-request', 1)),
  department(secondDepartment, single)('alice').execute(submission, request('department', 'same-request', 1)),
]);
const [firstDepartmentResult, secondDepartmentResult] = separateDepartments;
check(firstDepartmentResult?.ok && firstDepartmentResult.value.value.kind === 'submitted' && firstDepartmentResult.value.value.route.kind === 'manager-and-finance', 'FirstDepartmentIsolation');
check(secondDepartmentResult?.ok && secondDepartmentResult.value.value.kind === 'submitted' && secondDepartmentResult.value.value.route.kind === 'manager-only', 'SecondDepartmentIsolation');
check(firstDepartment.writes === 1 && secondDepartment.writes === 1, 'DepartmentStorageIsolation');
const repository = new MemoryExpenses(draft('low', 99999), draft('high', 100000), draft('single', 100000));
const scoped = department(repository, dual), otherDepartment = department(repository, single);
// The same pure function is callable without JSX, Context, Application or DB.
const original = draft('pure', 100000), before = JSON.stringify(original);
const pure = submitExpense.run({ loaded: { expense: original, actor: actor('alice'), request: request('pure', 'pure', 1) }, policy: dual });
check(pure.ok && pure.value.next.route.kind === 'manager-and-finance', 'PureRouteAtThreshold');
check(before === JSON.stringify(original), 'PureInputMutated');
check(!v.safeParse(ExpenseSchema, { ...draft('invalid', 1), kind: 'manager-approved' }).success, 'PendingApprovalMustHaveApprovers');
if (false) {
  // @ts-expect-error A pending finance approval requires both approver facts.
  const invalid: ManagerApproved = { ...original, kind: 'manager-approved' }; void invalid;
  // @ts-expect-error Component props cannot replace the validated actor with a string.
  void <Actors.Provider value="alice"><ExpenseBusiness policy={dual} /></Actors.Provider>;
  const left = defineOperation('left', () => ({ load: async (input: { left: string }) => ok(input.left), execute: (value: string) => ok(value), save: async (value: string) => ok(value) }));
  const right = defineOperation('right', () => ({ load: async (input: { right: number }) => ok(input.right), execute: (value: number) => ok(value), save: async (value: number) => ok(value) }));
  const selected = Math.random() < 0.5 ? left : right;
  const app = scoped('alice');
  void app.execute(selected, { left: 'safe', right: 1 });
  // @ts-expect-error All runtime-selected candidates must accept the input.
  void app.execute(selected, { left: 'unsafe' });

}
const low = await scoped('alice').execute(submission, request('low', 'low-submit', 1));
check(low.ok && low.value.value.kind === 'submitted' && low.value.value.route.kind === 'manager-only', 'BelowThresholdRoute');
const lowApproved = await scoped('boss').execute(approval, request('low', 'low-approve', 2));
check(lowApproved.ok && lowApproved.value.value.kind === 'approved' && lowApproved.value.value.approval.kind === 'manager-only', 'LowManagerFinalApproval');
const [high, oneStep] = await Promise.all([
  scoped('alice').execute(submission, request('high', 'shared-department-request', 1)),
  otherDepartment('alice').execute(submission, request('single', 'other-department-request', 1)),
]);
check(high.ok && high.value.value.kind === 'submitted' && high.value.value.route.kind === 'manager-and-finance', 'HighDepartmentRoute');
check(oneStep.ok && oneStep.value.value.kind === 'submitted' && oneStep.value.value.route.kind === 'manager-only', 'DepartmentPolicyLeaked');
let writes = repository.writes;
const premature = await scoped('finance').execute(financeApproval, request('high', 'early-finance', 2));
check(!premature.ok && premature.error === 'InvalidState' && writes === repository.writes, 'FinanceBeforeManager');
const self = await scoped('alice').execute(approval, request('high', 'self', 2));
check(!self.ok && self.error === 'Forbidden' && writes === repository.writes, 'SelfApproval');
// Changing the current department's policy cannot erase the persisted route.
const manager = await otherDepartment('boss').executeDetailed(approval, request('high', 'manager', 2));
check(manager.result.ok && manager.result.value.value.kind === 'manager-approved', 'PolicyChangeSkippedFinance');
check(manager.result.value.value.managerApprovedBy === 'boss' && manager.result.value.value.financeApprover === 'finance', 'ApproversLost');
writes = repository.writes;
for (const id of ['alice', 'boss', 'other']) {
  const denied = await scoped(id).execute(financeApproval, request('high', `denied-${id}`, 3));
  check(!denied.ok && denied.error === 'Forbidden' && repository.writes === writes, 'UnauthorizedFinanceApproval');
}
const finance = await scoped('finance').executeDetailed(financeApproval, request('high', 'finance', 3));
check(finance.result.ok && finance.result.value.value.kind === 'approved', 'FinanceApprovalFailed');
check(finance.result.value.value.approvedBy === 'finance' && finance.result.value.value.approval.kind === 'manager-and-finance' && finance.result.value.value.approval.managerApprovedBy === 'boss', 'ApprovalAuditLost');
const trace = finance.attempt?.trace ?? [];
check(trace.some(row => row.step === 'check-finance') && trace.some(row => row.step === 'finance-approve'), 'FinanceInternalTrace');
writes = repository.writes;
const replay = await scoped('finance').execute(financeApproval, request('high', 'finance', 3));
check(replay.ok && replay.value.kind === 'replayed' && repository.writes === writes, 'FinanceReplayWroteAgain');
const mismatch = await scoped('finance').execute(financeApproval, request('low', 'finance', 3));
check(!mismatch.ok && mismatch.error === 'IdempotencyConflict', 'FinanceReplayInputMismatch');
const rerouted = await otherDepartment('boss').execute(approval, request('single', 'single-approve', 2));
check(rerouted.ok && rerouted.value.value.kind === 'approved', 'SingleDepartmentIncorrect');
// Return from the intermediate state, then resubmit under the current policy.
repository.rows.set('return', draft('return', 100000));
await scoped('alice').execute(submission, request('return', 'return-submit', 1));
await scoped('boss').execute(approval, request('return', 'return-manager', 2));
const returned = await scoped('boss').execute(sendBack, request('return', 'returned', 3, 'Fix receipt'));
check(returned.ok && returned.value.value.kind === 'returned', 'IntermediateReturn');
const resubmitted = await otherDepartment('alice').execute(submission, request('return', 'resubmit', 4));
check(resubmitted.ok && resubmitted.value.value.kind === 'submitted' && resubmitted.value.value.route.kind === 'manager-only', 'ResubmissionDidNotUseCurrentPolicy');
const invalidPolicy = v.parse(ApprovalPolicySchema, { kind: 'manager-and-finance', threshold: 1, financeApprover: 'alice' });
repository.rows.set('bad-policy', draft('bad-policy', 1)); writes = repository.writes;
const invalid = await department(repository, invalidPolicy)('alice').execute(submission, request('bad-policy', 'bad-policy', 1));
check(!invalid.ok && invalid.error === 'InvalidApprovalPolicy' && repository.writes === writes, 'PolicyAllowedSelfFinance');
const io = [repository.reads, repository.lookups, repository.writes].join();
try { department(repository, { kind: 'manager-and-finance', threshold: -1, financeApprover: actor('finance').id })('alice'); throw new Error('InvalidConfigurationAccepted'); }
catch (error) { check(error instanceof v.ValiError, 'ExpectedInvalidPolicyValidation'); }
check(io === [repository.reads, repository.lookups, repository.writes].join(), 'InvalidPolicyStartedIO');
console.log('Dual approval: pure core, threshold, department props/Providers, persisted policy, authorization, trace, replay, return/resubmit and invalid-policy IO boundary passed.');
