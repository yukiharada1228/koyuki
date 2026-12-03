import { test } from 'node:test';
import assert from 'node:assert/strict';
import { submitExpense, approveExpense, withdrawExpense, parseActor, parseRequest, parseExpense, type Expense, type Loaded } from '../examples/react-server-expenses/domain.js';
import { startExpenseService, submission, approval, withdrawal } from '../examples/react-server-expenses/application.js';
import type { ExpenseRepository } from '../examples/react-server-expenses/ports.js';
import { MemoryExpenses } from '../examples/react-server-expenses/repository.js';
import { actor, request, value } from '../examples/react-server-expenses/lesson.js';
import { verifyExpenseLesson } from '../examples/react-server-expenses/verify.js';
import { verifyExpenseComposition } from '../examples/react-server-expenses/verify-composition.js';

declare const typeOnlyRoot: Awaited<ReturnType<typeof startExpenseService>>;

const owner = actor('owner', 'employee'), manager = actor('manager', 'manager'), other = actor('other', 'employee');
const input = request('expense-1', 'request-1', 1);
const draft: Expense = { id: input.id, owner: owner.id, manager: manager.id, kind: 'draft', amount: 1200, purpose: 'Customer visit', version: 1 };
const submitted: Expense = { ...draft, kind: 'submitted', version: 2 };
const approved: Expense = { ...draft, kind: 'approved', approvedBy: manager.id, version: 3 };
const withdrawn: Expense = { ...draft, kind: 'withdrawn', withdrawnBy: owner.id, previous: submitted, version: 3 };

test('an application-owned React root composes the expense service with another operation', async () => {
  const result = await verifyExpenseComposition();
  assert.equal(result.status, 'ready');
  assert.equal(result.expense.kind, 'submitted');
  assert.equal(result.saves, 1);
});

test('expense rules cover all 36 state/actor/operation combinations without React or writes', () => {
  for (const expense of [draft, submitted, approved, withdrawn]) for (const currentActor of [owner, manager, other]) {
    const loaded: Loaded = { expense, actor: currentActor, request: input, approvalLimit: 10000 };
    const before = structuredClone(loaded);
    for (const rule of [submitExpense, approveExpense, withdrawExpense]) {
      const result = rule.run(loaded);
      const expected = (rule === submitExpense && expense.kind === 'draft' && currentActor === owner)
        || (rule === approveExpense && expense.kind === 'submitted' && currentActor === manager)
        || (rule === withdrawExpense && expense.kind === 'submitted' && currentActor === owner);
      assert.equal(result.ok, expected, [expense.kind, currentActor.id, rule === submitExpense ? 'submit' : rule === approveExpense ? 'approve' : 'withdraw'].join('/'));
      assert.deepEqual(loaded, before);
    }
  }
});

test('expense public-import lesson submits, approves, withdraws and replays with one save per change', async () => {
  const result = await verifyExpenseLesson();
  assert.equal(result.saves, 4);
  assert.equal(result.withdrawn.kind, 'withdrawn');
});

test('restored expense states validate required fields and withdrawal history', () => {
  for (const expense of [draft, submitted, approved, withdrawn]) assert.equal(parseExpense(expense).ok, true);
  for (const expense of [
    { ...draft, kind: 'approved' },
    { ...approved, approvedBy: owner.id },
    { ...withdrawn, previous: { ...submitted, version: 1 } },
    { ...withdrawn, previous: { ...submitted, amount: 999 } },
    { ...draft, amount: 0 },
    { ...draft, owner: ' owner ' },
  ]) assert.deepEqual(parseExpense(expense), { ok: false, error: 'InvalidExpense' });
  const paddedPurpose = parseExpense({ ...draft, purpose: ' Visit ' });
  assert.equal(paddedPurpose.ok && paddedPurpose.value.purpose, ' Visit ');
});

test('async receipt failure stops before loading state or saving', async () => {
  const repository = new MemoryExpenses([draft]); let loads = 0, saves = 0;
  const unavailable: ExpenseRepository = {
    load: input => { loads++; return repository.load(input); },
    lookup: async () => ({ ok: false, error: 'StorageUnavailable' }),
    save: (change, context) => { saves++; return repository.save(change, context); },
    deliver: (input, notify) => repository.deliver(input, notify),
  };
  const root = await startExpenseService(unavailable, owner, async () => {});
  try {
    const report = await root.execute(submission, input);
    assert.deepEqual(report.result, { ok: false, error: 'StorageUnavailable' });
    assert.equal(report.attempt, null);
    assert.equal(loads, 0); assert.equal(saves, 0);
  } finally { await root.unmountAsync(); }
});

test('a stale version is a storage conflict before transition and save', async () => {
  const repository = new MemoryExpenses([draft]);
  const root = await startExpenseService(repository, owner, async () => {});
  try {
    const report = await root.execute(submission, { ...input, expectedVersion: 2 });
    assert.deepEqual(report.result, { ok: false, error: 'Conflict' });
    assert.deepEqual(report.attempt?.trace, [{ step: 'expense.load', status: 'error' }]);
    assert.equal(repository.counts.saves, 0);
  } finally { await root.unmountAsync(); }
});

test('validated IDs reject interchange and invalid external input', () => {
  assert.deepEqual(parseActor({ id: '', role: 'employee' }), { ok: false, error: 'InvalidActor' });
  assert.deepEqual(parseRequest({ id: 'e', requestId: 'r', expectedVersion: 0 }), { ok: false, error: 'InvalidRequest' });
  if (false) {
    // @ts-expect-error ActorId is not an ExpenseId, even though both contain strings.
    const wrong: Loaded['request'] = { ...input, id: owner.id };
    void wrong;
    // @ts-expect-error The declaration preserves validated operation input.
    typeOnlyRoot.execute(submission, { id: 'raw-string', requestId: 'r', expectedVersion: 1 });
  }
});

test('failed rule keeps trace and stops save and notification; props set approval policy', async () => {
  const repository = new MemoryExpenses([submitted]);
  let notifications = 0;
  const root = await startExpenseService(repository, manager, async () => { notifications++; }, 1000);
  try {
    const report = await root.execute(approval, request('expense-1', 'limit', 2));
    assert.deepEqual(report.result, { ok: false, error: 'ApprovalLimit' });
    assert.equal(report.attempt?.trace?.some(step => step.step === 'authorize-approval' && step.status === 'error'), true);
    assert.equal(repository.counts.saves, 0);
    assert.equal(notifications, 0);
  } finally { await root.unmountAsync(); }
});

test('receipt includes operation, actor, policy and request input', async () => {
  const repository = new MemoryExpenses([draft]);
  const root = await startExpenseService(repository, owner, async () => {});
  try {
    await root.execute(submission, input);
    const mismatch = await root.execute(submission, { ...input, expectedVersion: 2 });
    const operationMismatch = await root.execute(withdrawal, input);
    assert.deepEqual(mismatch.result, { ok: false, error: 'IdempotencyConflict' });
    assert.deepEqual(operationMismatch.result, { ok: false, error: 'IdempotencyConflict' });
    assert.equal(repository.counts.saves, 1);
  } finally { await root.unmountAsync(); }
});

for (const phase of ['beforeCommit', 'afterCommit'] as const) {
  test('memory commit failure leaves no state or receipt; unknown response recovers without a second save: ' + phase, async () => {
    const repository = new MemoryExpenses([draft]);
    repository.faults[phase] = true;
    const root = await startExpenseService(repository, owner, async () => {});
    try {
      const report = await root.execute(submission, input);
      if (phase === 'beforeCommit') {
        assert.deepEqual(report.result, { ok: false, error: 'StorageUnavailable' });
        assert.equal(repository.counts.saves, 0);
        const original = await repository.load(input);
        assert.equal(original.ok && original.value.kind, 'draft');
        assert.deepEqual(repository.lookup(input, { operation: submission.name, actor: owner, approvalLimit: 10000 }), { ok: true, value: { kind: 'missing' } });
        repository.faults.beforeCommit = false;
        assert.equal(value(await root.execute(submission, input)).kind, 'submitted');
      } else {
        assert.equal(report.result.ok && report.result.value.kind, 'replayed');
        assert.equal(value(await root.execute(submission, input)).kind, 'submitted');
      }
      assert.equal(repository.counts.saves, 1);
    } finally { await root.unmountAsync(); }
  });
}

test('notification failure preserves success and pending delivery is retried by the outbox', async () => {
  const repository = new MemoryExpenses([draft]);
  let fail = true, delivered = 0;
  const attempts: string[] = [];
  const root = await startExpenseService(repository, owner, async event => {
    attempts.push(event.id);
    if (fail) throw Error('Offline');
    delivered++;
  });
  try {
    const report = await root.execute(submission, input);
    assert.equal(report.result.ok, true);
    assert.equal(report.deliveryFailures.length, 1);
    fail = false;
    const replay = await root.execute(submission, input);
    assert.equal(replay.result.ok && replay.result.value.kind, 'replayed');
    assert.equal(delivered, 1);
    assert.deepEqual(attempts, ['request-1:expense.changed.v1', 'request-1:expense.changed.v1']);
    assert.equal(repository.counts.saves, 1);
  } finally { await root.unmountAsync(); }
});

test('competing roots keep actors separate and CAS admits only one of approval or withdrawal', async () => {
  const repository = new MemoryExpenses([submitted]);
  const ownerRoot = await startExpenseService(repository, owner, async () => {});
  const managerRoot = await startExpenseService(repository, manager, async () => {});
  try {
    const results = await Promise.all([
      ownerRoot.execute(withdrawal, request('expense-1', 'owner-withdraw', 2)),
      managerRoot.execute(approval, request('expense-1', 'manager-approve', 2)),
    ]);
    assert.equal(results.filter(report => report.result.ok).length, 1);
    const winner = results.find(report => report.result.ok);
    assert.ok(winner);
    const expense = value(winner);
    if (expense.kind === 'withdrawn') assert.equal(expense.withdrawnBy, owner.id);
    else { assert.equal(expense.kind, 'approved'); if (expense.kind === 'approved') assert.equal(expense.approvedBy, manager.id); }
    assert.equal(repository.counts.saves, 1);
  } finally { await Promise.all([ownerRoot.unmountAsync(), managerRoot.unmountAsync()]); }
});

test('one root does not send another request pending notification through its notifier', async () => {
  const second = request('expense-2', 'second-submit', 1);
  const repository = new MemoryExpenses([draft, { ...draft, id: second.id, owner: other.id }]);
  let offline = true;
  const ownerEvents: string[] = [], otherEvents: string[] = [];
  const ownerRoot = await startExpenseService(repository, owner, async event => { if (offline) throw Error('Offline'); ownerEvents.push(event.expense.owner); });
  const otherRoot = await startExpenseService(repository, other, async event => { otherEvents.push(event.expense.owner); });
  try {
    assert.equal((await ownerRoot.execute(submission, input)).deliveryFailures.length, 1);
    await otherRoot.execute(submission, second);
    assert.deepEqual(otherEvents, [other.id]);
    offline = false;
    await ownerRoot.execute(submission, input);
    assert.deepEqual(ownerEvents, [owner.id]);
    assert.equal(repository.counts.saves, 2);
  } finally { await Promise.all([ownerRoot.unmountAsync(), otherRoot.unmountAsync()]); }
});

test('invalid configuration starts no business IO and unexpected save defects reject', async () => {
  const repository = new MemoryExpenses([draft]);
  await assert.rejects(startExpenseService(repository, owner, async () => {}, 0), /Invalid approval limit/);
  assert.deepEqual(repository.counts, { loads: 0, lookups: 0, saves: 0 });
  const defective: ExpenseRepository = {
    load: input => repository.load(input), lookup: (input, scope) => repository.lookup(input, scope),
    save: async () => { throw Error('save exploded'); }, deliver: (input, notify) => repository.deliver(input, notify),
  };
  const root = await startExpenseService(defective, owner, async () => {});
  try { await assert.rejects(root.execute(submission, input), /save exploded/); }
  finally { await root.unmountAsync(); }
});

test('an unexpected delivery adapter defect rejects without losing the committed receipt', async () => {
  const repository = new MemoryExpenses([draft]);
  const defect = new Error('broken delivery adapter');
  let fail = true, delivered = 0;
  const adapter: ExpenseRepository = {
    load: input => repository.load(input),
    lookup: (input, scope) => repository.lookup(input, scope),
    save: (change, scope) => repository.save(change, scope),
    deliver: (input, notify) => {
      if (fail) return Promise.reject(defect);
      return repository.deliver(input, notify);
    },
  };
  const root = await startExpenseService(adapter, owner, async () => { delivered++; });
  try {
    await assert.rejects(root.execute(submission, input), error => error === defect);
    assert.equal(repository.counts.saves, 1);
    assert.equal(delivered, 0);
    const loads = repository.counts.loads;
    fail = false;
    const recovered = await root.execute(submission, input);
    assert.equal(recovered.result.ok && recovered.result.value.kind, 'replayed');
    assert.equal(recovered.result.ok && recovered.result.value.value.kind, 'submitted');
    assert.equal(recovered.attempt, null);
    assert.deepEqual(recovered.deliveryFailures, []);
    assert.equal(repository.counts.saves, 1);
    assert.equal(repository.counts.loads, loads);
    assert.equal(delivered, 1);
    await root.execute(submission, input);
    assert.equal(repository.counts.saves, 1);
    assert.equal(delivered, 1);
  } finally { await root.unmountAsync(); }
});

test('receipt identity rejects changed definition version, actor and approval policy without another save', async () => {
  const repository = new MemoryExpenses([draft]);
  const root = await startExpenseService(repository, owner, async () => {});
  const scope = { operation: submission.name, actor: owner, approvalLimit: 10000 };
  try {
    const original = await root.execute(submission, input); assert(original.result.ok);
    for (const changed of [
      { ...scope, operation: 'expense.submit.v2' },
      { ...scope, actor: other },
      { ...scope, approvalLimit: 5000 },
    ]) {
      assert.deepEqual(await repository.lookup(input, changed), { ok: false, error: 'IdempotencyConflict' });
    }
    const replay = await root.execute(submission, input);
    assert(replay.result.ok && replay.result.value.kind === 'replayed');
    assert.deepEqual(replay.result.value.value, original.result.value.value);
    assert.equal(repository.counts.saves, 1);
  } finally { await root.unmountAsync(); }
});
