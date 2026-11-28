/** @jsx h */
import test from 'node:test';
import assert from 'node:assert/strict';
import { h, Operation, Guard, createApplication, defineOperation, defineResource, ExecutionAborted } from './framework/authoring.js';
import { ok, workflow, type ExecutionEvent } from './framework/index.js';

import { ReplayExpenses, replayedApproval, type ReplayExpenseRepository } from './experiments/react-business/expense-replay.js';
import { ReplaySqliteExpenses } from './expenses/sqlite-replay.js';
import { draftExpense, type Actor } from './expenses/domain.js';
import { expenseReplayCommands } from './expenses/replay.js';
const manager: Actor = { id: 'boss', role: 'manager', active: true };
const request = { requestId: 'approval', input: { id: 'one', expectedVersion: 2 } };
function deferred() { let resolve!: () => void; return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() }; }
async function seed(repository: ReplaySqliteExpenses) {
  const draft = draftExpense({ id: 'one', owner: 'owner', amount: 20000, receipt: true }); assert(draft.ok);
  assert(repository.insertDraft(draft.value).ok);
  const result = await expenseReplayCommands(repository, { id: 'owner', role: 'employee', active: true }).submit.run({ requestId: 'seed', input: { id: 'one', expectedVersion: 1 } }); assert(result.ok);
}
test('one app cancels only request A, preserves request B and closes Scope before reporting cancellation', async () => {
  const pending = deferred(), entered = deferred();
  const saves: string[] = [], events: ExecutionEvent[] = []; let acquired = 0, released = 0;
  const resource = defineResource('cancellation.input', () => async (input: { id: string }) => { if (input.id === 'A') { entered.resolve(); await pending.promise; } return ok(input); });
  const declaration = defineOperation('cancellation.parallel', {
    needs: resource,
    execute: workflow('calculate', (input: { id: string }) => ok(input)),
    useSave: () => async (value: { id: string }) => { saves.push(value.id); return ok(value); },
  });
  const app = createApplication(<Guard useCheck={() => () => ok(undefined)}><Operation operation={declaration} /></Guard>, {
    scope: { acquire: async () => { acquired++; return () => { released++; }; } }, observeExecution: event => events.push(event),
  });
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const a = app.executeDetailed(declaration, { id: 'A' }, { input: (_value, step) => step, result: result => result.ok }, options);
  const rejected = assert.rejects(a, cause => cause instanceof ExecutionAborted && !cause.commitMayHaveCompleted && cause.reason === 'cancel-A');
  try {
    await entered.promise;
    // Mutating the caller's options must not replace A's captured signal.
    options.signal = new AbortController().signal;
    const b = await app.executeDetailed(declaration, { id: 'B' }, { input: (_value, step) => step, result: result => result.ok });
    assert(b.result.ok); assert.deepEqual(b.result.value, { id: 'B' });
    assert(b.observations.some(row => row.step === 'calculate'));
    controller.abort('cancel-A'); await rejected;
    assert.deepEqual(saves, ['B']); assert.equal(acquired, 2); assert.equal(released, 2);
    assert(events.some(event => event.kind === 'span-completed' && event.status === 'aborted'));
    assert.deepEqual(events.filter(event => event.kind === 'completed').map(event => event.status).sort(), ['aborted', 'ok']);
    const completedCount = events.length;
    pending.resolve(); await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(events.length, completedCount, 'a non-cooperative load must not emit late completions');
    assert.deepEqual(saves, ['B']);
  } finally { pending.resolve(); }
});
test('already-aborted request starts neither Scope acquisition nor IO; default interpreter now supports per-request control', async () => {
  let io = 0, acquired = 0;
  const declaration = defineOperation('cancellation.preflight', () => ({ load: async (_input: number) => { io++; return ok(1); }, execute: (n: number) => ok(n), save: async (n: number) => { io++; return ok(n); } }));
  const controller = new AbortController(); controller.abort();
  const app = createApplication(<Operation operation={declaration} />, { scope: { acquire: async () => { acquired++; return () => {}; } } });
  await assert.rejects(app.execute(declaration, 1, { signal: controller.signal }), cause => cause instanceof ExecutionAborted && !cause.commitMayHaveCompleted);
  const legacy = createApplication(<Operation operation={declaration} />);
  const result = await legacy.execute(declaration, 1, { signal: new AbortController().signal });
  assert(result.ok); assert.equal(result.value, 1);
  assert.equal(io, 2); assert.equal(acquired, 0);
});
test('abort immediately after the adapter commit reports possible commit and same app recovers receipt', async () => {
  const repository = new ReplaySqliteExpenses(':memory:');
  try {
    await seed(repository); const controller = new AbortController(); let saves = 0, released = 0;
    const storage: ReplayExpenseRepository = {
      read: id => repository.read(id), load: (input, actor) => repository.load(input, actor), receipt: input => repository.receipt(input),
      async saveRequest(...args) { saves++; const result = await repository.saveRequest(...args); controller.abort('after-commit'); return result; },
    };
    const app = createApplication(<ReplayExpenses repository={storage} actor={manager} />, { scope: { acquire: async () => () => { released++; } } });
    await assert.rejects(app.executeDetailed(replayedApproval, request, undefined, { signal: controller.signal }), cause => cause instanceof ExecutionAborted && cause.commitMayHaveCompleted);
    assert.equal(released, 1);
    const recovered = await app.execute(replayedApproval, request);
    assert(recovered.ok); assert.equal(recovered.value.kind, 'replayed'); assert.equal(recovered.value.value.version, 3); assert.equal(saves, 1);
  } finally { repository.close(); }
});
test('abort after business completion does not revoke an acknowledged success or trigger another save', async () => {
  const repository = new ReplaySqliteExpenses(':memory:');
  try {
    await seed(repository); const controller = new AbortController();
    const app = createApplication(<ReplayExpenses repository={repository} actor={manager} />, { scope: {}, observeExecution: event => {
      if (event.kind === 'completed' && event.operation === replayedApproval.name && event.status === 'ok') controller.abort('acknowledged');
    } });
    const report = await app.executeDetailed(replayedApproval, request, undefined, { signal: controller.signal });
    assert(report.result.ok); assert.equal(report.result.value.kind, 'committed');
    const replay = await app.execute(replayedApproval, request); assert(replay.ok); assert.equal(replay.value.kind, 'replayed');
  } finally { repository.close(); }
});
test('a failing Scope finalizer remains a defect even when cancellation was requested', async () => {
  const entered = deferred(), pending = deferred(), controller = new AbortController();
  const defect = new Error('release-defect'); let released = 0;
  const declaration = defineOperation('cancellation.finalizer', () => ({
    load: async (_input: number) => { entered.resolve(); await pending.promise; return ok(1); },
    execute: (n: number) => ok(n), save: async (n: number) => ok(n),
  }));
  const app = createApplication(<Operation operation={declaration} />, { scope: { acquire: async () => () => { released++; throw defect; } } });
  const running = app.execute(declaration, 1, { signal: controller.signal });
  const rejected = assert.rejects(running, cause => cause === defect);
  try { await entered.promise; controller.abort(); await rejected; assert.equal(released, 1); }
  finally { pending.resolve(); }
});

test('Scope awaits asynchronous release and preserves a release defect after a successful commit', async () => {
  const failure = new Error('scope-release-failed');
  let saves = 0, releases = 0;
  const declaration = defineOperation('cancellation.release-defect', () => ({
    load: async (input: number) => ok(input),
    execute: (input: number) => ok(input + 1),
    save: async (value: number) => { saves++; return ok(value); },
  }));
  const app = createApplication(<Operation operation={declaration} />, { scope: {
    acquire: async () => async () => { await Promise.resolve(); releases++; throw failure; },
  } });
  await assert.rejects(app.execute(declaration, 1), cause => cause === failure);
  assert.equal(saves, 1); assert.equal(releases, 1);
});

test('cancelling a non-cooperative Guard closes its span and never begins receipt or business IO', async () => {
  const started = deferred(), pending = deferred();
  const events: ExecutionEvent[] = []; let io = 0, acquired = 0;
  const declaration = defineOperation('cancellation.guard', () => ({
    load: async (input: number) => { io++; return ok(input); },
    execute: (value: number) => ok(value), save: async (value: number) => { io++; return ok(value); },
  }));
  const app = createApplication(<Guard useCheck={() => async () => { started.resolve(); await pending.promise; return ok(undefined); }}>
    <Operation operation={declaration} />
  </Guard>, { observeExecution: event => events.push(event), scope: { acquire: async () => { acquired++; return () => {}; } } });
  const controller = new AbortController();
  const task = app.execute(declaration, 1, { signal: controller.signal });
  const rejected = assert.rejects(task, cause => cause instanceof ExecutionAborted && !cause.commitMayHaveCompleted);
  try {
    await started.promise; controller.abort(); await rejected;
    assert.equal(io, 0); assert.equal(acquired, 0);
    assert(events.some(event => event.kind === 'span-completed' && event.status === 'aborted'));
    const count = events.length;
    pending.resolve(); await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(events.length, count); assert.equal(io, 0);
  } finally { pending.resolve(); }
});
