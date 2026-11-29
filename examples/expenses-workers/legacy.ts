// Frozen alpha.7 storage/wire contract, derived from 3a49b64 domain.ts.
// Strict objects deliberately reject unknown stored fields instead of stripping them.
import * as v from 'valibot';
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
export const LegacyExpenseSchema = v.variant('kind', [
  v.strictObject({ ...details, kind: v.literal('draft') }),
  v.strictObject({ ...details, kind: v.literal('submitted') }),
  v.strictObject({ ...details, kind: v.literal('approved'), approvedBy: ActorId }),
  v.strictObject({ ...details, kind: v.literal('returned'), returnedBy: ActorId, reason: v.pipe(v.string(), v.minLength(1), v.maxLength(1000)) }),
]);
export type LegacyExpense = v.InferOutput<typeof LegacyExpenseSchema>;

export const LegacyOperation = v.picklist(['expense.submit.v1', 'expense.approve.v1', 'expense.return.v1']);
export type LegacyOperation = v.InferOutput<typeof LegacyOperation>;
export const LegacyEvent = v.strictObject({ id: v.pipe(v.string(), v.minLength(1), v.maxLength(200)), type: v.literal('expense.changed.v1'), payload: LegacyExpenseSchema });
