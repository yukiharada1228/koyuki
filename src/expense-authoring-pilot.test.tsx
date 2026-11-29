/** @jsx h */
import test from 'node:test';
import assert from 'node:assert/strict';
import { h, Fragment, Guard, Operation, createApplicationTemplate } from './framework/authoring.js';
import { ok, err, type Result, type Execution, type ReplayInputError, type ExecutionEvent } from './framework/index.js';
import * as current from './experiments/expense-budget/application.js';
import * as baseline from './experiments/expense-budget/baseline.js';
import { BudgetSqliteExpenses } from './experiments/expense-budget/sqlite.js';
import { budgetedApproval } from './experiments/expense-budget/domain.js';
import type { Repository, StorageError } from './experiments/expense-budget/repository.js';
import type { Actor, ExpenseState } from './expenses/domain.js';
const manager: Actor = { id: 'boss', role: 'manager', active: true };
const input = { id: 'one', expectedVersion: 2, requestId: 'approve' };
type Business = typeof current | typeof baseline;
const versions = [{ name: 'baseline', module: baseline }, { name: 'ordinary Hook', module: current }];
function store(owner = 'owner') {
  const db = new BudgetSqliteExpenses(':memory:');
  db.seed([{ kind: 'manager', id: 'one', owner, amount: 200000, receipt: true, version: 2 }], { id: 'engineering', available: 100000, version: 1 });
  return db;
}
function port(db: BudgetSqliteExpenses, calls: string[], pause?: () => Promise<void>): Repository {
  return {
    async load(request, actor) { calls.push(`load:${actor.id}`); await pause?.(); return db.load(request, actor); },
    receipt(request, identity) { calls.push(`receipt:${identity.actor.id}`); return db.receipt(request, identity); },
    save(change, request, identity, events) { calls.push(`save:${identity.actor.id}`); return db.save(change, request, identity, events); },
  };
}
function setup(business: Business, repository: Repository, send: current.Sink['send'] = async () => ok(null), events: ExecutionEvent[] = [], denied = false) {
  const template = createApplicationTemplate(<Guard useCheck={() => () => denied ? err('Denied') : ok(undefined)}><Fragment>
    <business.ExpenseBusiness repository={repository}/><business.ExpenseNotifications sink={{ send }}/>
  </Fragment></Guard>, { observeExecution: event => events.push(event) });
  return (actor: Actor) => template.scope(children => <business.ActorContext.Provider value={actor}>{children}</business.ActorContext.Provider>);
}
const rules = ['authorize-approval', 'approve', 'allocate-budget'];
for (const { name, module: business } of versions) {
  test(`${name}: one approval preserves pure rules, capture, live trace, save and historical replay`, async () => {
    const db = store(), calls: string[] = [], events: ExecutionEvent[] = [];
    try {
      const make = setup(business, port(db, calls), undefined, events), app = make(manager);
      assert.deepEqual(calls, []);
      const loaded = await db.load(input, manager); assert(loaded.ok);
      const before = structuredClone(loaded.value);
      const calculation = budgetedApproval.run(loaded.value);
      assert(calculation.ok); assert.deepEqual(loaded.value, before);
      const report = await app.executeDetailed(business.approval, input, { input: (_value, step) => step, result: result => result.ok });
      assert(report.result.ok && report.result.value.kind === 'committed');
      assert.deepEqual(report.result.value.value, calculation.value.expense.next);
      assert.deepEqual(calls, ['receipt:boss', 'load:boss', 'save:boss']);
      assert.equal(db.auditCount(), 1); assert.equal(db.snapshot().receipts, 1); assert.equal(db.snapshot().events.length, 1);
      assert.deepEqual(report.attempt?.trace?.filter(row => rules.includes(row.step)).map(row => row.step), rules);
      for (const rule of rules) {
        assert(report.observations.some(row => row.step === rule && row.result === true));
        assert(events.some(event => event.kind === 'span-completed' && event.step === rule && event.status === 'ok'));
      }
      // Resource wrappers may differ; domain stages must remain present and unmodified.
      assert.equal(report.attempt?.trace?.some(row => row.step === 'resource:expense-budget.approve.context'), business === baseline);
      const snapshot = db.snapshot(); calls.length = 0;
      const replay = await make(manager).executeDetailed(business.approval, input);
      assert(replay.result.ok && replay.result.value.kind === 'replayed');
      assert.deepEqual(replay.result.value.value, calculation.value.expense.next);
      assert.equal(replay.attempt, null); assert.equal(replay.publications.length, 0);
      assert.deepEqual(calls, ['receipt:boss']); assert.deepEqual(db.snapshot(), snapshot);
      assert.deepEqual(await app.execute(business.approval, { ...input, id: 'different' }), err({ kind: 'IdempotencyConflict' }));
      if (false) {
        // @ts-expect-error Request envelope keeps a string request ID.
        void app.execute(business.approval, { ...input, requestId: 1 });
        // @ts-expect-error Returning still requires a reason.
        void app.execute(business.correction, input);
        // @ts-expect-error Editing still requires amount and receipt.
        void app.execute(business.editing, input);
      }
    } finally { db.close(); }
  });
  test(`${name}: domain rejection and load failure stop calculation, save and notification`, async () => {
    for (const failure of ['missing', 'authorization', 'budget'] as const) {
      const db = store(), calls: string[] = []; let sends = 0;
      try {
        const repository = port(db, calls);
        const observed: Repository = { ...repository, async load(request, actor) {
          const result = await repository.load(request, actor);
          return !result.ok || failure !== 'budget' ? result : ok({ ...result.value, budget: { ...result.value.budget, available: -1 } });
        } };
        const app = setup(business, observed, async () => { sends++; return ok(null); })(failure === 'authorization' ? { ...manager, active: false } : manager);
        const before = db.snapshot();
        const report = await app.executeDetailed(business.approval, failure === 'missing' ? { ...input, id: 'missing' } : input);
        assert.deepEqual(report.result, err({ kind: failure === 'missing' ? 'Missing' : failure === 'authorization' ? 'Forbidden' : 'InvalidBudget' }));
        assert.deepEqual(calls, ['receipt:boss', 'load:boss']); assert.equal(sends, 0); assert.deepEqual(db.snapshot(), before);
      } finally { db.close(); }
    }
  });
  test(`${name}: Guard rejects before receipt IO and unexpected errors remain defects`, async () => {
    const db = store(), calls: string[] = [];
    try {
      const repository = port(db, calls);
      await assert.rejects(setup(business, repository, undefined, [], true)(manager).execute(business.approval, input), /ExecutionDenied/);
      assert.deepEqual(calls, []);
      const defect = Error('unexpected-load-failure');
      const broken: Repository = { ...repository, async load() { throw defect; } };
      await assert.rejects(setup(business, broken)(manager).execute(business.approval, input), error => error === defect);
      assert.deepEqual(calls, ['receipt:boss']); assert.equal(db.auditCount(), 0);
    } finally { db.close(); }
  });
  test(`${name}: receipt insertion failure rolls back every write and forbids notification`, async () => {
    const db = store(); let sends = 0;
    try {
      db.db.exec("CREATE TRIGGER fail_receipt BEFORE INSERT ON receipts BEGIN SELECT RAISE(ABORT,'injected'); END");
      const before = db.snapshot();
      const result = await setup(business, db, async () => { sends++; return ok(null); })(manager).execute(business.approval, input);
      assert.deepEqual(result, err({ kind: 'StorageFailed' }));
      assert.deepEqual(db.snapshot(), before); assert.equal(db.auditCount(), 0); assert.equal(sends, 0);
    } finally { db.close(); }
  });
  test(`${name}: notification failure retains committed result and delivery can retry separately`, async () => {
    const db = store(); let sends = 0, online = false;
    try {
      const app = setup(business, db, async () => { sends++; return online ? ok(null) : err('Unavailable'); })(manager);
      const report = await app.executeDetailed(business.approval, input);
      assert(report.result.ok && report.result.value.kind === 'committed');
      assert.equal(report.deliveries[0]?.status, 'error'); assert.equal(db.auditCount(), 1);
      assert((await app.execute(business.approval, input)).ok); assert.equal(sends, 1);
      online = true; const delivery = await app.deliver(db.snapshot().events[0]!);
      assert.equal(delivery.deliveries[0]?.status, 'ok'); assert.equal(sends, 2); assert.equal(db.auditCount(), 1);
    } finally { db.close(); }
  });
  test(`${name}: an unknown commit response resolves from receipt without a second save`, async () => {
    const db = store(), calls: string[] = [];
    try {
      const repository = port(db, calls);
      const uncertain: Repository = { ...repository, async save(change, request, identity, events) {
        const result = await repository.save(change, request, identity, events);
        return result.ok ? err({ kind: 'StorageFailed' }) : result;
      } };
      const app = setup(business, uncertain)(manager);
      const recovered = await app.executeDetailed(business.approval, input);
      assert(recovered.result.ok && recovered.result.value.kind === 'replayed');
      assert.deepEqual(calls, ['receipt:boss', 'load:boss', 'save:boss', 'receipt:boss']);
      assert.equal(db.auditCount(), 1); assert.equal(db.snapshot().events.length, 1);
      assert.equal(recovered.publications.length, 0);
    } finally { db.close(); }
  });
  test(`${name}: concurrent duplicate approvals commit once`, async () => {
    const db = store();
    try {
      const scope = setup(business, db), a = scope(manager), b = scope(manager);
      const results = await Promise.all([a.execute(business.approval, input), b.execute(business.approval, input)]);
      assert(results.every(result => result.ok));
      assert.equal(results.filter(result => result.ok && result.value.kind === 'committed').length, 1);
      assert.equal(results.filter(result => result.ok && result.value.kind === 'replayed').length, 1);
      assert.equal(db.auditCount(), 1); assert.equal(db.snapshot().receipts, 1); assert.equal(db.snapshot().events.length, 1);
    } finally { db.close(); }
  });
  test(`${name}: one reusable tree isolates concurrent actors, requests and Repository providers`, async () => {
    const east = store(), west = store('west-owner'), calls: string[] = [], live: ExecutionEvent[] = [];
    try {
      let release!: () => void, entered!: () => void, waiting = 0;
      const ready = new Promise<void>(resolve => { entered = resolve; });
      const gate = new Promise<void>(resolve => { release = resolve; });
      const pause = async () => { if (++waiting === 2) entered(); await gate; };
      // One immutable declaration tree; Repository and Actor are supplied per request.
      const tree = <Fragment><Operation operation={business.approval}/><business.ExpenseNotifications sink={{ send: async () => ok(null) }}/></Fragment>;
      const template = createApplicationTemplate(tree, { observeExecution: event => live.push(event) });
      const scope = (repository: Repository, actor: Actor) => template.scope(children =>
        <business.Expenses.Provider value={repository}><business.ActorContext.Provider value={actor}>{children}</business.ActorContext.Provider></business.Expenses.Provider>);
      const mutableActor = { ...manager };
      const a = scope(port(east, calls, pause), mutableActor);
      const other = scope(port(west, calls, pause), { ...manager, id: 'other-boss' });
      const first = a.execute(business.approval, input), second = other.execute(business.approval, input);
      mutableActor.id = 'mutated-after-mount';
      await ready;
      assert(live.some(event => event.kind === 'span-started' && event.step === `${business.approval.name}:load`));
      assert(!live.some(event => event.kind === 'completed'));
      assert.equal(east.auditCount() + west.auditCount(), 0);
      release(); const results = await Promise.all([first, second]);
      assert.deepEqual(results.map(result => result.ok && result.value.value.owner), ['owner', 'west-owner']);
      assert(results.every(result => result.ok)); assert(calls.includes('save:boss')); assert(calls.includes('save:other-boss'));
      assert(!calls.some(call => call.includes('mutated-after-mount'))); assert.equal(east.auditCount(), 1); assert.equal(west.auditCount(), 1);
    } finally { east.close(); west.close(); }
  });
}
// Both authoring forms expose the same exact public error and success contract.
type Equal<A,B>=(<T>()=>T extends A?1:2) extends (<T>()=>T extends B?1:2)?true:false;
type ApprovalError=Extract<ReturnType<typeof budgetedApproval.run>,{ok:false}>['error'];
function inference(repository: Repository) {
  const modern=setup(current,repository)(manager).execute(current.approval,input);
  const old=setup(baseline,repository)(manager).execute(baseline.approval,input);
  const exact:Equal<typeof modern,Promise<Result<Execution<ExpenseState>,ApprovalError|StorageError|ReplayInputError>>>=true;
  const same:Equal<typeof modern,typeof old>=true;void exact;void same;
}
void inference;
