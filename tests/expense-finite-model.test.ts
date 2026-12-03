import test from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { exploreModel } from '../packages/koyuki/src/testing.js';
import { finiteModel, implementation, reference, invariant, type Event } from './expenses/reference-model.js';

test('explicit expense model exhausts finite amounts, actors, approval and rejection with independent implementation checks', () => {
  const coverage = new Set<string>();
  const report = exploreModel({ ...finiteModel, check: (before, event, expected) => {
    coverage.add(before.kind + ':' + event.type);
    return finiteModel.check(before, event, expected);
  } });
  assert.equal(report.kind, 'passed', JSON.stringify(report));
  assert(report.states > 12 && report.transitions > 100);
  for (const terminal of ['approved', 'rejected']) assert(coverage.has(terminal + ':approve'));
  assert(coverage.has('finance:approve')); assert(coverage.has('manager:reject'));
});

test('self-approval bypass yields a replayable shortest implementation counterexample', () => {
  const broken = exploreModel({ ...finiteModel, check: (before, event, expected) => {
    // Deliberately mutate only the implementation side: impersonate a reviewer for owner approvals.
    const supplied = event.type === 'approve' && event.actor.id === 'owner' && event.actor.role === 'manager'
      ? { ...event, actor: { id: 'boss', role: 'manager' as const, active: true } } : event;
    return isDeepStrictEqual(implementation(before, supplied), expected.output);
  } });
  assert(broken.kind === 'counterexample' && broken.reason === 'implementation');
  assert.equal(broken.witness.events.length, 2);
  const last = broken.witness.events.at(-1); assert(last?.type === 'approve' && last.actor.id === 'owner');
  const referencePath = broken.witness.events.reduce((state, event) => reference(state, event).state, broken.witness.initial);
  assert(invariant(referencePath));
});

test('model invariants detect forbidden approval state and exploration cutoffs never claim proof', () => {
  const start = finiteModel.initial[0]; assert(start);
  const bad = { ...start, kind: 'approved' as const, receipt: true as const, approval: { kind: 'manager' as const, manager: 'owner' } };
  const report = exploreModel({ ...finiteModel, initial: [bad] });
  assert(report.kind === 'counterexample' && report.reason === 'invariant');
  assert.deepEqual(report.witness.events, []);
  const limited = exploreModel({ ...finiteModel, limits: { depth: 0, states: 256, transitions: 8192 } });
  assert.equal(limited.kind, 'limited');
  const event: Event = { type: 'approve', actor: { id: 'boss', role: 'manager', active: true }, reason: '' };
  assert.deepEqual(implementation(bad, event), { ok: false, error: 'InvalidState' });
});
