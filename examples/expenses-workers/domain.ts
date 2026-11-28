import * as v from 'valibot';
import { workflow, ok, err, type Result } from 'koyuki';

const identifier = v.pipe(v.string(), v.regex(/^[a-zA-Z0-9_-]{1,80}$/));
export const ExpenseId = v.pipe(identifier, v.brand('ExpenseId'));
export const ActorId = v.pipe(identifier, v.brand('ActorId'));
export const ActorSchema = v.object({ id: ActorId });
export type Actor = v.InferOutput<typeof ActorSchema>;
const version = v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(Number.MAX_SAFE_INTEGER - 1));
export const RequestSchema = v.strictObject({
  id: ExpenseId,
  requestId: v.pipe(identifier, v.brand('RequestId')),
  expectedVersion: version,
  reason: v.optional(v.pipe(v.string(), v.maxLength(1000)), ''),
});
export type Request = v.InferOutput<typeof RequestSchema>;
const details = { id: ExpenseId, owner: ActorId, manager: ActorId, amount: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(Number.MAX_SAFE_INTEGER)), purpose: v.pipe(v.string(), v.minLength(1), v.maxLength(1000)), version: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(Number.MAX_SAFE_INTEGER)) };
export const ExpenseSchema = v.variant('kind', [
  v.object({ ...details, kind: v.literal('draft') }),
  v.object({ ...details, kind: v.literal('submitted') }),
  v.object({ ...details, kind: v.literal('approved'), approvedBy: ActorId }),
  v.object({ ...details, kind: v.literal('returned'), returnedBy: ActorId, reason: v.pipe(v.string(), v.minLength(1), v.maxLength(1000)) }),
]);
export type Expense = v.InferOutput<typeof ExpenseSchema>;
export interface Loaded { readonly expense: Expense; readonly actor: Actor; readonly request: Request }
export interface Change { readonly next: Expense; readonly expectedVersion: number }
export type RuleError = 'Forbidden' | 'InvalidState' | 'ReasonRequired';
function owner(loaded: Loaded): Result<Loaded, RuleError> {
  return loaded.expense.owner === loaded.actor.id ? ok(loaded) : err('Forbidden');
}
function manager(loaded: Loaded): Result<Loaded, RuleError> {
  const { expense, actor } = loaded;
  return expense.manager === actor.id && expense.owner !== actor.id ? ok(loaded) : err('Forbidden');
}
function fields(expense: Expense) {
  const { id, owner, manager, amount, purpose, version } = expense;
  return { id, owner, manager, amount, purpose, version };
}
function change(expense: Expense, expectedVersion: number): Change {
  return { next: { ...expense, version: expectedVersion + 1 }, expectedVersion };
}
export const submitExpense = workflow('check-owner', owner).then('submit', ({ expense, request }): Result<Change, RuleError> =>
  expense.kind === 'draft' || expense.kind === 'returned'
    ? ok(change({ ...fields(expense), kind: 'submitted' }, request.expectedVersion)) : err('InvalidState'));
export const approveExpense = workflow('check-manager', manager).then('approve', ({ expense, actor, request }): Result<Change, RuleError> =>
  expense.kind === 'submitted'
    ? ok(change({ ...fields(expense), kind: 'approved', approvedBy: actor.id }, request.expectedVersion)) : err('InvalidState'));
export const returnExpense = workflow('check-manager', manager).then('return', ({ expense, actor, request }): Result<Change, RuleError> => {
  if (expense.kind !== 'submitted') return err('InvalidState');
  const reason = request.reason.trim();
  return reason ? ok(change({ ...fields(expense), kind: 'returned', returnedBy: actor.id, reason }, request.expectedVersion)) : err('ReasonRequired');
});
