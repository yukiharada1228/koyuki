/** @jsx h */
import test from 'node:test';
import assert from 'node:assert/strict';
import { h, createApplication } from './framework/authoring.js';
import { ok, err } from './framework/index.js';
import { EffectExpenses, effectBudgetApproval } from './experiments/effect-comparison/approval.js';
import { budgetApprovalProcess } from './experiments/react-business/expense-budget.js';

import type { Loaded } from './expenses/domain.js';
const input = { id: 'one', expectedVersion: 1 };
const loaded: Loaded = { input, actor: { id: 'boss', role: 'manager', active: true }, current: { kind: 'manager', id: 'one', owner: 'owner', amount: 10000, receipt: true, version: 1 } };
test('Effect trial preserves existing budget calculation and expected errors', async () => {
  for (const mode of ['success', 'policy', 'limit', 'forbidden'] as const) {
    let reads = 0;
    const policies = { read: async () => { reads++; return mode === 'policy' ? err('BudgetUnavailable' as const) : ok({ approvalLimit: mode === 'limit' ? 1 : 20000 }); } };
    const value = mode === 'forbidden' ? { ...loaded, actor: { ...loaded.actor, active: false } } : loaded;
    const repository = { load: async () => ok(value), save: async (change: import('./expenses/domain.js').Change) => ok(change) };
    const app = createApplication(<EffectExpenses repository={repository} policies={policies} actor={value.actor} />, { scope: {} });
    const actual = await app.execute(effectBudgetApproval, input);
    assert.equal(reads, mode === 'forbidden' ? 0 : 1);
    assert.deepEqual(actual, await budgetApprovalProcess(policies).run(value));
  }
});
test('JSX and Hooks retain internal budget rules without a nested Process', async () => {
  let saves = 0, reads = 0;
  const repository = { load: async () => ok(loaded), save: async () => { saves++; return err('SaveFailed' as const); } };
  const policies = { read: async () => { reads++; return ok({ approvalLimit: 20000 }); } };
  const app = createApplication(<EffectExpenses repository={repository} policies={policies} actor={loaded.actor} />, { scope: {} });
  assert.equal(reads + saves, 0);
  const report = await app.executeDetailed(effectBudgetApproval, input);
  assert.deepEqual(report.result, err('SaveFailed')); assert.equal(saves, 1);
  assert(report.trace.some(row => row.step === 'check-budget-policy'));
});
test('Effect does not turn policy defects into expected business errors', async () => {
  const repository = { load: async () => ok(loaded), save: async (change: import('./expenses/domain.js').Change) => ok(change) };
  const app = createApplication(<EffectExpenses repository={repository} policies={{ read: async () => { throw new Error('policy-defect'); } }} actor={loaded.actor} />, { scope: {} });
  await assert.rejects(app.execute(effectBudgetApproval, input), /policy-defect/);
});
test('budget Resource migration retains receipt replay, policy ordering and one SQLite commit', async () => {
  const { ReplaySqliteExpenses } = await import('./expenses/sqlite-replay.js');
  const { draftExpense } = await import('./expenses/domain.js');
  const { expenseReplayCommands } = await import('./expenses/replay.js');
  const { ReplayExpenseRepositoryContext } = await import('./experiments/react-business/expense-replay.js');
  const { BudgetPolicyContext } = await import('./experiments/react-business/expense-budget.js');
  const { ActorContext } = await import('./experiments/react-business/expense.js');
  const { Operation } = await import('./framework/authoring.js');
  const { replayedBudgetApproval } = await import('./experiments/effect-comparison/approval.js');
  for (const engine of [undefined, {}]) {
    const repository = new ReplaySqliteExpenses(':memory:'); let reads = 0, saves = 0;
    try {
      const draft = draftExpense({ id: 'one', owner: 'owner', amount: 20000, receipt: true }); assert(draft.ok); assert(repository.insertDraft(draft.value).ok);
      assert((await expenseReplayCommands(repository, { id: 'owner', role: 'employee', active: true }).submit.run({ requestId: 'seed', input: { id: 'one', expectedVersion: 1 } })).ok);
      const storage = { read: repository.read.bind(repository), load: repository.load.bind(repository), receipt: repository.receipt.bind(repository),
        saveRequest: async (...args: Parameters<typeof repository.saveRequest>) => { saves++; return repository.saveRequest(...args); } };
      const app = createApplication(<ReplayExpenseRepositoryContext.Provider value={storage}>
        <BudgetPolicyContext.Provider value={{ read: async () => { reads++; return ok({ approvalLimit: 30000 }); } }}>
          <ActorContext.Provider value={loaded.actor}><Operation operation={replayedBudgetApproval} /></ActorContext.Provider>
        </BudgetPolicyContext.Provider>
      </ReplayExpenseRepositoryContext.Provider>, { scope: engine });
      const request = { requestId: 'budget', input: { id: 'one', expectedVersion: 2 } };
      const report = await app.executeDetailed(replayedBudgetApproval, request);
      assert(report.result.ok); assert.equal(report.result.value.kind, 'committed');
      assert(report.attempt?.trace?.some(row => row.step === 'check-budget-policy'));
      assert(report.attempt?.trace?.some(row => row.step === 'resource:authorize-approval'));
      const replay = await app.execute(replayedBudgetApproval, request); assert(replay.ok); assert.equal(replay.value.kind, 'replayed');
      assert.equal(reads, 1); assert.equal(saves, 1);
    } finally { repository.close(); }
  }
});
