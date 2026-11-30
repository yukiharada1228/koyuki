import test from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { workflow, ok, withReplay, type Execution, type Receipt, type Result } from '../packages/koyuki/src/index.js';
import { validateSubmission, submit, validateApproval, approve, type ExpenseState } from './expenses/domain.js';
const submitExpense = workflow('validate', validateSubmission).then('submit', submit);
const approveExpense = workflow('authorize', validateApproval).then('approve', approve);
const options = { seed: 20261128, numRuns: 100 };
test('generated expense command sequences preserve business authorization, state and version', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 200000 }), fc.array(fc.record({ submit: fc.boolean(), owner: fc.boolean() }), { maxLength: 50 }), (amount, commands) => {
    let state: ExpenseState = { id: 'one', kind: 'draft', owner: 'owner', receipt: true, version: 1, amount };
    for (const command of commands) {
      const before: ExpenseState = structuredClone(state);
      const actor = command.owner ? { id: 'owner', role: 'employee' as const, active: true } : { id: 'boss', role: 'manager' as const, active: true };
      const result = (command.submit ? submitExpense : approveExpense).run({ current: Object.freeze(state), actor, input: { id: 'one', expectedVersion: state.version } });
      // Independent state/actor oracle, not another call into the implementation.
      const allowed: boolean = command.submit ? state.kind === 'draft' && command.owner : state.kind === 'manager' && !command.owner;
      assert.equal(result.ok, allowed);
      assert.deepEqual(state, before);
      if (result.ok) {
        assert.equal(result.value.expectedVersion, before.version);
        assert.equal(result.value.next.version, before.version + 1);
        const expected = command.submit ? amount <= 3000 ? 'approved' : 'manager' : amount > 100000 ? 'finance' : 'approved';
        assert.equal(result.value.next.kind, expected); state = result.value.next;
      }
    }
  }), options);
});
test('generated duplicate requests and failed commits retain the replay contract', async () => {
  await fc.assert(fc.asyncProperty(fc.array(fc.record({ id: fc.integer({ min: 0, max: 8 }), fail: fc.boolean() }), { maxLength: 40 }), async requests => {
    const receipts = new Map<number, number>(); let commits = 0;
    const command = withReplay({ run: async (input: { id: number; fail: boolean }): Promise<Result<Execution<number>, 'Offline'>> => {
      if (input.fail) return { ok: false, error: 'Offline' };
      // The adapter, not withReplay, makes mutation + receipt atomic.
      commits++; receipts.set(input.id, commits); return ok({ kind: 'committed', value: commits });
    } }, {
      lookup: async ({ id }): Promise<Result<Receipt<number>, never>> => {
        const value = receipts.get(id); return ok(value === undefined ? { kind: 'missing' } : { kind: 'found', value });
      }, resolveAfter: () => false,
    });
    const model = new Map<number, number>(); let expectedCommits = 0;
    for (const input of requests) {
      const cached = model.get(input.id);
      const result = await command.run(input);
      if (cached !== undefined) assert.deepEqual(result, ok({ kind: 'replayed', value: cached }));
      else if (input.fail) assert.deepEqual(result, { ok: false, error: 'Offline' });
      else { model.set(input.id, ++expectedCommits); assert.deepEqual(result, ok({ kind: 'committed', value: expectedCommits })); }
      assert.equal(commits, expectedCommits);
    }
  }), options);
});
