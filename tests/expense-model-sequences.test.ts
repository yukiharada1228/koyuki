import test from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { sampleModel } from 'koyuki/testing';
import { initial, events, reference, compare, invariant, implementation, type Event } from './expenses/reference-model.js';

const seeds = [0, 42, 0xffffffff];
test('seeded expense sequences cover money boundaries, permission failures, approvals and rejections with independent expected output', () => {
  const failures = new Set<string>(), states = new Set<string>(), amounts = new Set<number>();
  let transitions = 0;
  for (const origin of initial) for (const seed of seeds) {
    const model = { initial: [origin], seed, limits: { cases: 6, length: 20, shrinkAttempts: 100 }, events: () => events,
      step: reference, invariant, check: (before: typeof origin, event: Event, expected: ReturnType<typeof reference>) => {
        states.add(before.kind); amounts.add(before.amount); transitions++;
        if (!expected.output.ok) failures.add(expected.output.error);
        return compare(before, event, expected);
      } };
    const report = sampleModel(model); assert.equal(report.kind, 'sampled', JSON.stringify(report));
    // Replaying the same seed and pure model must yield the same sampling result.
    assert.deepEqual(sampleModel({ ...model, check: compare }), report);
  }
  assert.equal(transitions, initial.length * seeds.length * 6 * 20);
  assert.deepEqual([...amounts].sort((a, b) => a - b), [0, 1, 3000, 3001, 100000, 100001]);
  for (const state of ['draft', 'manager', 'finance', 'approved', 'rejected']) assert(states.has(state), state);
  for (const error of ['InvalidState', 'Forbidden', 'SelfApproval', 'InvalidAmount', 'ReceiptRequired', 'ReasonRequired']) assert(failures.has(error), error);
});

test('expense counterexamples reproduce by seed and shrink both the event sequence and initial amount', () => {
  const origin = initial.find(state => state.amount === 100001 && state.receipt); assert(origin);
  const owner = { id: 'owner', role: 'employee' as const, active: true };
  const self = { id: 'owner', role: 'manager' as const, active: true };
  const inactive = { id: 'boss', role: 'manager' as const, active: false };
  const options = { initial: [origin], seed: 42, limits: { cases: 1, length: 64, shrinkAttempts: 300 },
    events: (state: typeof origin): readonly Event[] => state.kind === 'draft'
      ? [{ type: 'approve', actor: inactive, reason: '' }, { type: 'submit', actor: owner, reason: '' }]
      : [{ type: 'approve', actor: inactive, reason: '' }, { type: 'approve', actor: self, reason: '' }],
    step: reference, invariant,
    shrinkInitial: (state: typeof origin) => [0, 1, 3000, 3001].filter(amount => amount < state.amount).map(amount => ({ ...state, amount })),
    check: (before: typeof origin, event: Event, expected: ReturnType<typeof reference>) => {
      const supplied = event.type === 'approve' && event.actor.id === 'owner'
        ? { ...event, actor: { id: 'boss', role: 'manager' as const, active: true } } : event;
      return isDeepStrictEqual(implementation(before, supplied), expected.output);
    },
  };
  const result = sampleModel(options);
  assert(result.kind === 'counterexample' && result.reason === 'implementation');
  assert.deepEqual(sampleModel(options), result);
  assert.equal(result.seed, 42); assert.equal(result.shrink, 'one-deletion-minimal');
  assert.equal(result.witness.initial.amount, 3001);
  assert.deepEqual(result.witness.events.map(event => event.type), ['submit', 'approve']);
  assert(result.original.events.length > result.witness.events.length);
});
