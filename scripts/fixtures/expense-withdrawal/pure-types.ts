import * as v from 'valibot';
import { workflow, defineResource, defineOperation, defineEvent, emit, ok, type Result, type Execution } from 'koyuki';
import { ExpenseSchema, ActorSchema, ActorId, ExpenseId, RequestSchema, withdrawExpense, approveExpense, financeApproveExpense, returnExpense, type Expense, type Withdrawn } from './domain.js';
import { createExpenseApp, withdrawal, type ExpenseRepository, type StorageError } from './application.js';
function check(value: unknown, message: string): asserts value { if (!value) throw Error(message); }
const request = v.parse(RequestSchema, { id: 'pure', requestId: 'pure', expectedVersion: 1, reason: ' changed plans ' });
const details = { id: 'pure', owner: 'employee', manager: 'manager', amount: 100000, purpose: 'Travel', version: 1 };
const states = [
  { kind: 'draft' }, { kind: 'submitted', route: { kind: 'manager-only' } },
  { kind: 'submitted', route: { kind: 'manager-and-finance', financeApprover: 'finance' } },
  { kind: 'manager-approved', managerApprovedBy: 'manager', financeApprover: 'finance' },
  { kind: 'approved', approvedBy: 'manager', approval: { kind: 'manager-only' } },
  { kind: 'returned', returnedBy: 'manager', reason: 'fix' },
];
let withdrawn: Withdrawn | undefined;
for (const state of states) for (const id of ['employee', 'manager', 'finance', 'outsider']) {
  const expense = v.parse(ExpenseSchema, { ...details, ...state });
  const before = JSON.stringify(expense), actor = v.parse(ActorSchema, { id });
  const result = withdrawExpense.run({ expense, actor, request });
  const allowed = id === 'employee' && (expense.kind === 'submitted' || expense.kind === 'manager-approved');
  check(result.ok === allowed, 'StateActorMatrix'); check(JSON.stringify(expense) === before, 'InputMutation');
  if (result.ok) {
    const next = result.value.next; withdrawn = next;
    check(next.kind === 'withdrawn' && next.withdrawnBy === actor.id && next.version === 2 && next.withdrawalReason === 'changed plans', 'WithdrawalEvidence');
    check(JSON.stringify(next.previous) === before, 'PreviousStateLost');
    check(next.previous !== expense, 'PreviousStateAliased');
    for (const [flow, approver] of [[approveExpense, 'manager'], [financeApproveExpense, 'finance'], [returnExpense, 'manager']] as const) {
      check(!flow.run({ expense: next, actor: v.parse(ActorSchema, { id: approver }), request }).ok, 'WithdrawnTransitionAccepted');
    }
    check(!withdrawExpense.run({ expense: next, actor, request }).ok, 'WithdrawTwice');
  }
}
check(withdrawn, 'NoSuccessfulWithdrawal');
check(!v.safeParse(ExpenseSchema, { ...withdrawn, previous: { ...details, kind: 'draft' } }).success, 'ImpossiblePreviousState');
check(!v.safeParse(ExpenseSchema, { ...withdrawn, withdrawnBy: v.parse(ActorId, 'outsider') }).success, 'InconsistentWithdrawalActor');
check(!v.safeParse(ExpenseSchema, { ...withdrawn, version: 99 }).success, 'InconsistentWithdrawalVersion');
export function infer(repository: ExpenseRepository) {
  return createExpenseApp(repository, v.parse(ActorSchema, { id: 'employee' })).execute(withdrawal, request);
}
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
const exact: Equal<Awaited<ReturnType<typeof infer>>, Result<Execution<Expense>, StorageError | 'Forbidden' | 'InvalidState' | { readonly kind: 'ReplayInputNotCloneable' }>> = true;
const exactRule: Equal<ReturnType<typeof withdrawExpense.run>, Result<{ readonly next: Withdrawn; readonly expectedVersion: number }, 'Forbidden' | 'InvalidState'>> = true;
void exact; void exactRule;
function negativeTypes(repository: ExpenseRepository) {
if (false) {
  const actor = v.parse(ActorId, 'employee');
  // @ts-expect-error Actor IDs cannot be used as expense IDs.
  const mixed: v.InferOutput<typeof ExpenseId> = actor; void mixed;
  // @ts-expect-error Withdrawal must preserve a pending previous state and withdrawal evidence.
  const impossible: Withdrawn = { ...details, kind: 'withdrawn' }; void impossible;
  // @ts-expect-error Adjacent rule inputs must accept the previous output.
  workflow('string', (_input: string) => ok('text')).then('number', (input: number) => ok(input));
  const text = defineResource('text', () => (_input: string) => ok('text'));
  // @ts-expect-error Resource output cannot feed a number-only decision.
  defineOperation('bad-resource', { needs: text, execute: (value: number) => ok(value), useSave: () => async (value: number) => ok(value) });
  const event = defineEvent<{ id: string }>('typed-event');
  // @ts-expect-error Event payload must satisfy the declared event type.
  emit(event, (_input: number) => ({ id: 123 }));
  const app = createExpenseApp(repository, { id: actor });
  // @ts-expect-error A validated numeric version is required.
  void app.execute(withdrawal, { ...request, expectedVersion: '1' });
}
}
void negativeTypes;
console.log('Pure withdrawal: state/actor matrix, preserved snapshot, immutable input, terminal-state rejection and public type contracts passed.');
