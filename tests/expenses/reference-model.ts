import { isDeepStrictEqual } from 'node:util';
import { workflow, ok, err, type Result } from '../../packages/koyuki/src/index.js';
import type { FiniteModel, ModelStep } from '../../packages/koyuki/src/testing.js';
import { validateSubmission, submit, validateApproval, approve, validateRejection, reject, type Actor, type ExpenseState } from './domain.js';

export interface Event { readonly type: 'submit' | 'approve' | 'reject'; readonly actor: Actor; readonly reason: string }
export type Failure = 'InvalidState' | 'Forbidden' | 'SelfApproval' | 'ReasonRequired' | 'InvalidExpense' | 'InvalidAmount' | 'InactiveEmployee' | 'ReceiptRequired';
export type Outcome = Result<ExpenseState, Failure>;
export const actors: readonly Actor[] = [
  { id: 'owner', role: 'employee', active: true }, { id: 'owner', role: 'manager', active: true },
  { id: 'owner', role: 'finance', active: true }, { id: 'boss', role: 'manager', active: true },
  { id: 'finance', role: 'finance', active: true }, { id: 'boss', role: 'manager', active: false },
  { id: 'stranger', role: 'employee', active: true },
];
export const events: readonly Event[] = actors.flatMap(actor => [
  { type: 'submit', actor, reason: '' }, { type: 'approve', actor, reason: '' },
  { type: 'reject', actor, reason: '' }, { type: 'reject', actor, reason: ' correction ' },
]);
export const amounts = [0, 1, 3000, 3001, 100000, 100001];
export const initial: readonly ExpenseState[] = amounts.flatMap(amount => [true, false].map(receipt => ({
  id: 'one', kind: 'draft' as const, owner: 'owner', version: 1, amount, receipt,
})));

/** Independent specification. No validators, domain constructors or workflows calculate expected output. */
export function reference(before: ExpenseState, event: Event): ModelStep<ExpenseState, Outcome> {
  const denied = (error: Failure): ModelStep<ExpenseState, Outcome> => ({ state: before, output: err(error) });
  const data = { id: before.id, owner: before.owner, amount: before.amount, receipt: before.receipt, version: before.version + 1 };
  const accepted = (state: ExpenseState): ModelStep<ExpenseState, Outcome> => ({ state, output: ok(state) });
  if (event.type === 'submit') {
    if (before.kind !== 'draft') return denied('InvalidState');
    if (!event.actor.active || event.actor.id !== before.owner) return denied('Forbidden');
    if (!Number.isSafeInteger(before.amount) || before.amount <= 0) return denied('InvalidAmount');
    if (before.amount <= 3000) return accepted({ ...data, kind: 'approved', approval: { kind: 'automatic' } });
    if (!before.receipt) return denied('ReceiptRequired');
    return accepted({ ...data, kind: 'manager', receipt: true });
  }
  if (before.kind !== 'manager' && before.kind !== 'finance') return denied('InvalidState');
  if (event.actor.id === before.owner) return denied('SelfApproval');
  if (!event.actor.active || event.actor.role !== before.kind) return denied('Forbidden');
  if (event.type === 'reject') {
    if (!event.reason.trim()) return denied('ReasonRequired');
    return accepted({ ...data, ...(before.kind === 'finance' ? { manager: before.manager } : {}), kind: 'rejected', by: event.actor.id, reason: event.reason.trim() });
  }
  if (before.kind === 'manager') return before.amount > 100000
    ? accepted({ ...data, kind: 'finance', receipt: true, manager: event.actor.id })
    : accepted({ ...data, kind: 'approved', receipt: true, approval: { kind: 'manager', manager: event.actor.id } });
  return accepted({ ...data, kind: 'approved', receipt: true, approval: { kind: 'finance', manager: before.manager, finance: event.actor.id } });
}
const submitFlow = workflow('validate', validateSubmission).then('submit', submit);
const approveFlow = workflow('authorize', validateApproval).then('approve', approve);
const rejectFlow = workflow('authorize-rejection', validateRejection).then('reject', reject);
export function implementation(before: ExpenseState, event: Event): Outcome {
  const source = event.type === 'submit' ? submitFlow : event.type === 'approve' ? approveFlow : rejectFlow;
  const result = source.run({ current: before, actor: event.actor, input: { id: before.id, expectedVersion: before.version, reason: event.reason } });
  return result.ok ? ok(result.value.next) : err(result.error.kind);
}
export function invariant(state: ExpenseState): boolean {
  return state.kind !== 'approved' || state.approval.kind === 'automatic' || (state.approval.manager !== state.owner
    && (state.approval.kind !== 'finance' || state.approval.finance !== state.owner));
}
export function compare(before: ExpenseState, event: Event, expected: ModelStep<ExpenseState, Outcome>): boolean {
  const snapshot = structuredClone(before);
  const actual = implementation(before, event);
  return isDeepStrictEqual(before, snapshot) && isDeepStrictEqual(actual, expected.output);
}
export const finiteModel: FiniteModel<ExpenseState, Event, Outcome> = {
  initial, key: state => JSON.stringify(state), events: () => events, step: reference, check: compare, invariant,
  limits: { depth: 8, states: 256, transitions: 8192 },
};
