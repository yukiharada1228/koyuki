/** @jsx h */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { h, Fragment, createApplication, createApplicationTemplate, Guard, On, defineOperation, Operation, useContext, type ExecutionScopeOptions } from './framework/authoring.js';
import { ok, err, workflow, type Result, type ExecutionEvent } from './framework/index.js';
import { createEffectExpenseApp } from './experiments/effect-comparison/application.js';
import { ActorContext, ExpenseRepositoryContext, expenseContext, approveExpense, type ExpenseRepository } from './experiments/react-business/expense.js';

import { ReplayExpenses, replayedApproval, expenseChanged, type ReplayExpenseRepository } from './experiments/react-business/expense-replay.js';
import { ReplaySqliteExpenses } from './expenses/sqlite-replay.js';
import { expenseReplayCommands } from './expenses/replay.js';
import { draftExpense, type Actor } from './expenses/domain.js';
const employee: Actor = { id: 'owner', role: 'employee', active: true };
const manager: Actor = { id: 'boss', role: 'manager', active: true };
const request = { requestId: 'approval', input: { id: 'one', expectedVersion: 2 } };
function value<T, E>(result: Result<T, E>): T { assert(result.ok); return result.value; }
async function seed(repository: ReplaySqliteExpenses, id = 'one') {
  value(repository.insertDraft(value(draftExpense({ id, owner: 'owner', amount: 20000, receipt: true }))));
  value(await expenseReplayCommands(repository, employee).submit.run({ requestId: `seed-${id}`, input: { id, expectedVersion: 1 } }));
}
function port(repository: ReplaySqliteExpenses, calls: string[]): ReplayExpenseRepository {
  return { read: id => repository.read(id),
    load: async (input, actor) => { calls.push(`load:${actor.id}`); return repository.load(input, actor); },
    receipt: identity => { calls.push(`lookup:${identity.actor.id}`); return repository.receipt(identity); },
    saveRequest: (identity, change, events) => { calls.push(`save:${identity.actor.id}`); return repository.saveRequest(identity, change, events); },
  };
}
function shared(title: string, body: (makeScope: () => ExecutionScopeOptions | undefined) => Promise<void>) {
  for (const label of ['default', 'scoped'] as const) {
    test(`${label}: ${title}`, () => body(() => label === 'scoped' ? {} : undefined));
  }
}
for (const engine of ['default', 'scoped'] as const) {
  test(`${engine}: same declaration retains SQLite commit, replay, internal trace and captured values`, async () => {
    const repository = new ReplaySqliteExpenses(':memory:');
    try {
      await seed(repository); const calls: string[] = [], events: ExecutionEvent[] = [];
      const app = createApplication(<ReplayExpenses repository={port(repository, calls)} actor={manager} />, { scope: engine === 'scoped' ? {} : undefined, observeExecution: event => events.push(event) });
      assert.deepEqual(calls, []);
      const report = await app.executeDetailed(replayedApproval, request, { input: (_input, step) => step, result: result => result.ok });
      assert(report.result.ok); assert.equal(report.result.value.kind, 'committed');
      assert.deepEqual(report.attempt?.trace, [
        { step: 'resource:expense-approval-context', status: 'ok' },
        { step: 'expense.approve.v1:load', status: 'ok' },
        { step: 'authorize-approval', status: 'ok' },
        { step: 'approve', status: 'ok' },
        { step: 'expense.approve.v1', status: 'ok' },
      ]);
      assert.deepEqual(report.trace, [{ kind: 'snapshot', status: 'ok' }, { kind: 'lookup', phase: 'before', status: 'missing' }, { kind: 'command', status: 'committed' }]);
      assert.deepEqual(report.attempt?.plan, { kind: 'write', operation: replayedApproval.name, input: {
        expectedVersion: 2, next: { id: 'one', owner: 'owner', amount: 20000, receipt: true, version: 3, kind: 'approved', approval: { kind: 'manager', manager: 'boss' } },
      } });
      assert(report.observations.some(row => row.step === 'approve' && row.result));
      assert(events.some(event => event.kind === 'span-completed' && event.step === 'approve'));
      assert.deepEqual(calls, ['lookup:boss', 'load:boss', 'save:boss']);
      calls.length = 0;
      const replay = await app.executeDetailed(replayedApproval, request);
      assert(replay.result.ok); assert.equal(replay.result.value.kind, 'replayed'); assert.equal(replay.attempt, null);
      assert.equal(replay.publications.length, 0); assert.deepEqual(calls, ['lookup:boss']);
      const mismatch = await app.execute(replayedApproval, { ...request, input: { id: 'other', expectedVersion: 2 } });
      assert(!mismatch.ok); assert.equal(mismatch.error.kind, 'IdempotencyConflict');
    } finally { repository.close(); }
  });
}
test('Effect scopes isolate actors, deny guards before receipt IO and release resources on failure', async () => {
  const repository = new ReplaySqliteExpenses(':memory:');
  try {
    await seed(repository); const calls: string[] = []; let acquired = 0, released = 0;
    const template = createEffectExpenseApp(port(repository, calls), { acquire: async () => { acquired++; return () => { released++; }; } });
    const denied = template.scope(children => <ActorContext.Provider value={manager}><Guard useCheck={() => () => err('Denied')}>{children}</Guard></ActorContext.Provider>);
    await assert.rejects(denied.execute(replayedApproval, request), /ExecutionDenied/); assert.equal(calls.length, 0);
    const ownerApp = template.scope(children => <ActorContext.Provider value={employee}>{children}</ActorContext.Provider>);
    const managerApp = template.scope(children => <ActorContext.Provider value={manager}>{children}</ActorContext.Provider>);
    const [ownerResult, managerResult] = await Promise.all([
      ownerApp.execute(replayedApproval, { ...request, requestId: 'owner-request' }), managerApp.execute(replayedApproval, request),
    ]);
    assert(!ownerResult.ok); assert.equal(ownerResult.error.kind, 'SelfApproval'); assert(managerResult.ok);
    assert(!calls.includes('save:owner')); assert.equal(acquired, 2); assert.equal(released, 2);
  } finally { repository.close(); }
});
shared('path retains saved result when notification fails; save failure stops delivery', async makeScope => {
  const repository = new ReplaySqliteExpenses(':memory:');
  try {
    await seed(repository); let notifications = 0;
    const notification = defineOperation('effect.notify.v1', () => ({
      load: async (input: { id: string }) => ok(input),
      execute: workflow('prepare-notification', (input: { id: string }) => ok(input)),
      save: async () => { notifications++; return err('Unavailable' as const); },
    }));
    const root = (storage: ReplayExpenseRepository) => <Fragment>
      <ReplayExpenses repository={storage} actor={manager} /><On event={expenseChanged} operation={notification} />
    </Fragment>;
    const failing = { ...port(repository, []), saveRequest: async () => err({ kind: 'RepositoryUnavailable' as const }) };
    const failed = await createApplication(root(failing), { scope: makeScope() }).executeDetailed(replayedApproval, request);
    assert(!failed.result.ok); assert.equal(notifications, 0);
    const committed = await createApplication(root(repository), { scope: makeScope() }).executeDetailed(replayedApproval, request);
    assert(committed.result.ok); assert.equal(committed.result.value.kind, 'committed');
    assert.equal(notifications, 1); assert.equal(committed.deliveries[0]?.status, 'error');
    assert.equal(value(repository.read('one')).kind, 'approved');
  } finally { repository.close(); }
});
shared('resolves an unknown commit from durable receipt after DB reconnection', async makeScope => {
  const directory = mkdtempSync(join(tmpdir(), 'koyuki-effect-replay-'));
  const path = join(directory, 'expenses.db'); let repository = new ReplaySqliteExpenses(path);
  try {
    await seed(repository); const calls: string[] = [];
    const uncertain = { ...port(repository, calls), async saveRequest(...args: Parameters<ReplayExpenseRepository['saveRequest']>) {
      const result = await repository.saveRequest(...args); assert(result.ok); return err({ kind: 'RepositoryUnavailable' as const });
    } };
    const report = await createApplication(<ReplayExpenses repository={uncertain} actor={manager} />, { scope: makeScope() }).executeDetailed(replayedApproval, request);
    assert(report.result.ok); assert.equal(report.result.value.kind, 'replayed'); assert(report.attempt && !report.attempt.result.ok);
    repository.close(); repository = new ReplaySqliteExpenses(path);
    const replay = await createApplication(<ReplayExpenses repository={repository} actor={manager} />, { scope: makeScope() }).execute(replayedApproval, request);
    assert(replay.ok); assert.equal(replay.value.kind, 'replayed'); assert.equal(replay.value.value.version, 3);
  } finally { repository.close(); rmSync(directory, { recursive: true, force: true }); }
});
test('Effect interruption before commit stops save and releases the execution scope', async () => {
  const repository = new ReplaySqliteExpenses(':memory:');
  let resume!: () => void, entered!: () => void;
  const waiting = new Promise<void>(resolve => { resume = resolve; }), started = new Promise<void>(resolve => { entered = resolve; });
  try {
    await seed(repository); const calls: string[] = [], controller = new AbortController(); let released = 0;
    const slow = { ...port(repository, calls), async load(...args: Parameters<ReplayExpenseRepository['load']>) { entered(); await waiting; return repository.load(...args); } };
    const app = createApplication(<ReplayExpenses repository={slow} actor={manager} />, { scope: { acquire: async () => () => { released++; } } });
    const running = app.execute(replayedApproval, request, { signal: controller.signal }); const rejected = assert.rejects(running);
    await started; controller.abort(); await rejected; resume(); await Promise.resolve();
    assert(!calls.includes('save:boss')); assert.equal(released, 1); assert.equal(value(repository.read('one')).kind, 'manager');
  } finally { resume(); repository.close(); }
});
shared('concurrent duplicate approvals commit once with the adapter receipt boundary', async makeScope => {
  const repository = new ReplaySqliteExpenses(':memory:');
  try {
    await seed(repository);
    const app = createApplication(<ReplayExpenses repository={repository} actor={manager} />, { scope: makeScope() });
    const results = await Promise.all([app.execute(replayedApproval, request), app.execute(replayedApproval, request)]);
    assert.deepEqual(results.map(result => value(result).kind).sort(), ['committed', 'replayed']);
    assert.equal(value(repository.read('one')).version, 3);
  } finally { repository.close(); }
});
shared('receipt write failure rolls back state and allows retry after repair', async makeScope => {
  class BrokenReceipt extends ReplaySqliteExpenses {
    breakReceipt() { this.db.exec("CREATE TRIGGER fail_receipt BEFORE INSERT ON expense_receipts BEGIN SELECT RAISE(ABORT, 'receipt-broken'); END"); }
    repair() { this.db.exec('DROP TRIGGER fail_receipt'); }
  }
  const repository = new BrokenReceipt(':memory:');
  try {
    await seed(repository); const eventCount = repository.events.pending().length; repository.breakReceipt();
    const app = createApplication(<ReplayExpenses repository={repository} actor={manager} />, { scope: makeScope() });
    assert(!(await app.execute(replayedApproval, request)).ok);
    assert.equal(value(repository.read('one')).version, 2);
    assert.equal(repository.events.pending().length, eventCount);
    assert.equal(value(repository.receipt({ ...request, actor: manager, operation: 'approve' })).kind, 'missing');
    repository.repair(); assert((await app.execute(replayedApproval, request)).ok);
    assert.equal(repository.events.pending().length, eventCount + 1);
    assert.equal(value(repository.read('one')).version, 3);
  } finally { repository.close(); }
});
test('Effect defers cancellation during commit; a later scope recovers the durable success', async () => {
  const repository = new ReplaySqliteExpenses(':memory:');
  let resume!: () => void, entered!: () => void;
  const pending = new Promise<void>(resolve => { resume = resolve; }), started = new Promise<void>(resolve => { entered = resolve; });
  try {
    await seed(repository); const controller = new AbortController(); let released = 0;
    const slow = { ...port(repository, []), async saveRequest(...args: Parameters<ReplayExpenseRepository['saveRequest']>) {
      entered(); await pending; return repository.saveRequest(...args);
    } };
    const app = createApplication(<ReplayExpenses repository={slow} actor={manager} />, { scope: { acquire: async () => () => { released++; } } });
    const running = app.execute(replayedApproval, request, { signal: controller.signal }); const rejected = assert.rejects(running);
    await started; controller.abort(); await Promise.resolve(); assert.equal(released, 0);
    resume(); await rejected; assert.equal(released, 1);
    const report = await createApplication(<ReplayExpenses repository={repository} actor={manager} />, { scope: {} }).execute(replayedApproval, request);
    assert(report.ok); assert.equal(report.value.kind, 'replayed'); assert.equal(report.value.value.version, 3);
  } finally { resume(); repository.close(); }
});
test('Effect plain operation retains domain errors, exact single save and resource finalization on defects', async () => {
  const { Expenses, approval } = await import('./experiments/react-business/expense.js');
  let saves = 0, released = 0;
  const current = { kind: 'manager', id: 'one', owner: 'owner', amount: 20000, receipt: true, version: 2 } as const;
  const repository = { load: async (input: { id: string; expectedVersion: number }, actor: Actor) => ok({ input, actor, current }),
    save: async () => { saves++; return err('SaveFailed' as const); } };
  const app = createApplication(<Expenses repository={repository} actor={manager} />, { scope: {} });
  assert.deepEqual(await app.execute(approval, request.input), err('SaveFailed')); assert.equal(saves, 1);
  const bad = { ...repository, load: async () => { throw new Error('storage-defect'); } };
  const faulty = createApplication(<Expenses repository={bad} actor={manager} />, { scope: { acquire: async () => () => { released++; } } });
  await assert.rejects(faulty.execute(approval, request.input)); assert.equal(released, 1); assert.equal(saves, 1);
  const forbidden = createApplication(<Expenses repository={repository} actor={employee} />, { scope: {} });
  assert.deepEqual(await forbidden.execute(approval, request.input), err({ kind: 'SelfApproval' })); assert.equal(saves, 1);
});
shared('business failures and defects stop later rules and persistence', async makeScope => {
  let saves = 0, later = 0;
  const defect = new Error('repository-broken');
  for (const mode of ['business', 'load-defect', 'rule-defect'] as const) {
    const declaration = defineOperation(`contract.${mode}`, () => ({
      load: async (_input: { id: string }) => { if (mode === 'load-defect') throw defect; return ok(1); },
      execute: workflow('check', (_value: number): Result<number, 'Forbidden'> => {
        if (mode === 'rule-defect') throw defect;
        return err('Forbidden');
      }).then('must-not-run', value => { later++; return ok(value); }),
      save: async (value: number) => { saves++; return ok(value); },
    }));
    const app = createApplication(<Operation operation={declaration} />, { scope: makeScope() });
    if (mode === 'business') assert.deepEqual(await app.execute(declaration, { id: 'one' }), err('Forbidden'));
    else await assert.rejects(app.execute(declaration, { id: 'one' }), cause => cause === defect);
  }
  assert.equal(later, 0); assert.equal(saves, 0);
});
shared('Guard denies before receipt lookup and load, including successful replay', async makeScope => {
  const repository = new ReplaySqliteExpenses(':memory:');
  try {
    await seed(repository); const calls: string[] = [];
    const allowed = createApplication(<ReplayExpenses repository={repository} actor={manager} />, { scope: makeScope() });
    value(await allowed.execute(replayedApproval, request));
    const denied = createApplication(<Guard useCheck={() => () => err('Denied')}>
      <ReplayExpenses repository={port(repository, calls)} actor={manager} />
    </Guard>, { scope: makeScope() });
    await assert.rejects(denied.execute(replayedApproval, request), /ExecutionDenied/);
    assert.equal(calls.length, 0);
  } finally { repository.close(); }
});
shared('one app isolates parallel inputs, actors and Repository Providers', async makeScope => {
  const seen: string[] = [], saved: string[] = [];
  let release!: () => void, entered!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; }), started = new Promise<void>(resolve => { entered = resolve; });
  function repository(name: string, slow: boolean): ExpenseRepository {
    return { async load(input, actor) {
      seen.push(`${name}:${input.id}:${actor.id}`);
      if (slow) { entered(); await pending; }
      return ok({ input, actor, current: { kind: 'manager', id: input.id, owner: 'owner', amount: 20000, receipt: true, version: 2 } });
    }, async save(change) { saved.push(`${name}:${change.next.id}`); return ok(change); } };
  }
  function operation(name: string) {
    return defineOperation(name, { needs: expenseContext, execute: approveExpense,
      useSave: () => { const repository = useContext(ExpenseRepositoryContext); return repository.save.bind(repository); } });
  }
  const left = operation('contract.left'), right = operation('contract.right');
  const root = <Fragment>
    <ExpenseRepositoryContext.Provider value={repository('left', true)}><ActorContext.Provider value={employee}><Operation operation={left} /></ActorContext.Provider></ExpenseRepositoryContext.Provider>
    <ExpenseRepositoryContext.Provider value={repository('right', false)}><ActorContext.Provider value={manager}><Operation operation={right} /></ActorContext.Provider></ExpenseRepositoryContext.Provider>
  </Fragment>;
  const app = createApplication(root, { scope: makeScope() });
  try {
    const slow = app.execute(left, { id: 'one', expectedVersion: 2 }); await started;
    const fast = await app.execute(right, { id: 'two', expectedVersion: 2 }); assert(fast.ok);
    release(); assert.deepEqual(await slow, err({ kind: 'SelfApproval' }));
    assert.deepEqual(seen, ['left:one:owner', 'right:two:boss']); assert.deepEqual(saved, ['right:two']);
  } finally { release(); }
});
shared('live spans are observable before load completes and detailed execution saves once', async makeScope => {
  const repository = new ReplaySqliteExpenses(':memory:');
  let resume!: () => void, entered!: () => void;
  const pending = new Promise<void>(resolve => { resume = resolve; }), started = new Promise<void>(resolve => { entered = resolve; });
  try {
    await seed(repository); const calls: string[] = [], events: ExecutionEvent[] = [];
    const storage = { ...port(repository, calls), async load(...args: Parameters<ReplayExpenseRepository['load']>) {
      entered(); await pending; return repository.load(...args);
    } };
    const app = createApplication(<ReplayExpenses repository={storage} actor={manager} />, { scope: makeScope(), observeExecution: event => events.push(event) });
    const running = app.executeDetailed(replayedApproval, request, { input: (_value, step) => step, result: result => result.ok });
    await started;
    assert(events.some(event => event.kind === 'span-started' && event.step === 'expense.approve.v1:load'));
    assert(!events.some(event => event.kind === 'completed'));
    resume(); const report = await running; assert(report.result.ok);
    assert.equal(calls.filter(call => call === 'save:boss').length, 1);
    assert.deepEqual(report.observations.filter(row => row.step === 'approve').map(row => row.result), [true]);
  } finally { resume(); repository.close(); }
});
shared('one operation retains distinct request envelopes through concurrent loads and caller mutation', async makeScope => {
  const repository = new ReplaySqliteExpenses(':memory:');
  let resume!: () => void, entered!: () => void;
  const pending = new Promise<void>(resolve => { resume = resolve; }), started = new Promise<void>(resolve => { entered = resolve; });
  try {
    await seed(repository); await seed(repository, 'two');
    const calls: string[] = [];
    const storage = { ...port(repository, calls), async load(...args: Parameters<ReplayExpenseRepository['load']>) {
      if (args[0].id === 'one') { entered(); await pending; }
      return repository.load(...args);
    } };
    const app = createApplication(<ReplayExpenses repository={storage} actor={manager} />, { scope: makeScope() });
    const original = { requestId: 'first', input: { id: 'one', expectedVersion: 2 } };
    const first = app.execute(replayedApproval, original); await started;
    original.input.id = 'two';
    const second = await app.execute(replayedApproval, { requestId: 'second', input: { id: 'two', expectedVersion: 2 } });
    assert(second.ok); assert.equal(second.value.value.id, 'two');
    resume(); const completed = await first; assert(completed.ok); assert.equal(completed.value.value.id, 'one');
    const replay = await app.execute(replayedApproval, { requestId: 'first', input: { id: 'one', expectedVersion: 2 } });
    assert(replay.ok); assert.equal(replay.value.kind, 'replayed'); assert.equal(replay.value.value.id, 'one');
    assert.equal(value(repository.read('one')).version, 3); assert.equal(value(repository.read('two')).version, 3);
  } finally { resume(); repository.close(); }
});
