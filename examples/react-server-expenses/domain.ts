import * as v from 'valibot';
import { ok, err, workflow, type Result } from 'koyuki/core';

const ActorId = v.pipe(v.string(), v.trim(), v.minLength(1), v.brand('ActorId'));
const ExpenseId = v.pipe(v.string(), v.trim(), v.minLength(1), v.brand('ExpenseId'));
const ActorSchema = v.strictObject({ id: ActorId, role: v.picklist(['employee', 'manager']) });
const RequestSchema = v.strictObject({
  id: ExpenseId,
  requestId: v.pipe(v.string(), v.trim(), v.minLength(1)),
  expectedVersion: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(Number.MAX_SAFE_INTEGER)),
});
export type Actor = v.InferOutput<typeof ActorSchema>;
export type Request = v.InferOutput<typeof RequestSchema>;
export function parseActor(raw: unknown): Result<Actor, 'InvalidActor'> {
  const parsed = v.safeParse(ActorSchema, raw);
  return parsed.success ? ok(parsed.output) : err('InvalidActor');
}
export function parseRequest(raw: unknown): Result<Request, 'InvalidRequest'> {
  const parsed = v.safeParse(RequestSchema, raw);
  return parsed.success ? ok(parsed.output) : err('InvalidRequest');
}
type Details = Readonly<{
  id: Request['id']; owner: Actor['id']; manager: Actor['id'];
  amount: number; purpose: string; version: number;
}>;
type Submitted = Details & { readonly kind: 'submitted' };
export type Expense = Details & (
  | { readonly kind: 'draft' }
  | { readonly kind: 'submitted' }
  | { readonly kind: 'approved'; readonly approvedBy: Actor['id'] }
  | { readonly kind: 'withdrawn'; readonly withdrawnBy: Actor['id']; readonly previous: Submitted }
);
const StoredActorId = v.pipe(v.string(), v.minLength(1), v.check(value => value === value.trim()), v.brand('ActorId'));
const StoredExpenseId = v.pipe(v.string(), v.minLength(1), v.check(value => value === value.trim()), v.brand('ExpenseId'));
const storedFields = {
  id: StoredExpenseId, owner: StoredActorId, manager: StoredActorId,
  amount: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(Number.MAX_SAFE_INTEGER)),
  purpose: v.pipe(v.string(), v.check(value => value.trim().length > 0)),
  version: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(Number.MAX_SAFE_INTEGER)),
};
const submittedSchema = v.strictObject({ ...storedFields, kind: v.literal('submitted') });
const ExpenseSchema = v.pipe(v.variant('kind', [
  v.strictObject({ ...storedFields, kind: v.literal('draft') }),
  submittedSchema,
  v.strictObject({ ...storedFields, kind: v.literal('approved'), approvedBy: StoredActorId }),
  v.strictObject({ ...storedFields, kind: v.literal('withdrawn'), withdrawnBy: StoredActorId, previous: submittedSchema }),
]), v.check(expense => {
  if (expense.kind === 'approved') return expense.approvedBy === expense.manager && expense.owner !== expense.manager;
  if (expense.kind !== 'withdrawn') return true;
  const previous = expense.previous;
  return expense.withdrawnBy === expense.owner && expense.version === previous.version + 1
    && expense.id === previous.id && expense.owner === previous.owner && expense.manager === previous.manager
    && expense.amount === previous.amount && expense.purpose === previous.purpose;
}));
export function parseExpense(raw: unknown): Result<Expense, 'InvalidExpense'> {
  const parsed = v.safeParse(ExpenseSchema, raw);
  return parsed.success ? ok(parsed.output) : err('InvalidExpense');
}
export type Loaded<E extends Expense = Expense> = Readonly<{
  expense: E; actor: Actor; request: Request; approvalLimit: number;
}>;
export type Change = Readonly<{ expense: Expense; request: Request }>;
export type SubmissionError = 'Forbidden' | 'InvalidState' | 'InvalidAmount' | 'PurposeRequired' | 'VersionExhausted';
export type ApprovalError = 'Forbidden' | 'InvalidState' | 'ApprovalLimit' | 'VersionExhausted';
export type WithdrawalError = 'Forbidden' | 'InvalidState' | 'VersionExhausted';
export type RuleError = SubmissionError | ApprovalError | WithdrawalError;
function details(expense: Expense): Details {
  return { id: expense.id, owner: expense.owner, manager: expense.manager,
    amount: expense.amount, purpose: expense.purpose, version: expense.version + 1 };
}
function checkVersion(loaded: Loaded): Result<Loaded, 'VersionExhausted'> {
  return Number.isSafeInteger(loaded.expense.version) && loaded.expense.version >= 1 && loaded.expense.version < Number.MAX_SAFE_INTEGER
    ? ok(loaded) : err('VersionExhausted');
}
export const submitExpense = workflow('authorize-submission', (loaded: Loaded): Result<Loaded, SubmissionError> => {
  const { expense, actor } = loaded;
  if (expense.owner !== actor.id) return err('Forbidden');
  if (expense.kind !== 'draft') return err('InvalidState');
  if (!Number.isSafeInteger(expense.amount) || expense.amount <= 0) return err('InvalidAmount');
  if (!expense.purpose.trim()) return err('PurposeRequired');
  return checkVersion(loaded);
}).then('submit', ({ expense, request }): Result<Change, never> =>
  ok({ expense: { ...details(expense), kind: 'submitted' }, request }));

export const approveExpense = workflow('authorize-approval', (loaded: Loaded): Result<Loaded, ApprovalError> => {
  const { expense, actor, approvalLimit } = loaded;
  if (actor.role !== 'manager' || expense.manager !== actor.id || expense.owner === actor.id) return err('Forbidden');
  if (expense.kind !== 'submitted') return err('InvalidState');
  if (expense.amount > approvalLimit) return err('ApprovalLimit');
  return checkVersion(loaded);
}).then('approve', ({ expense, actor, request }): Result<Change, never> =>
  ok({ expense: { ...details(expense), kind: 'approved', approvedBy: actor.id }, request }));

export const withdrawExpense = workflow('authorize-withdrawal', (loaded: Loaded): Result<Loaded<Submitted>, WithdrawalError> => {
  const { expense, actor } = loaded;
  if (expense.owner !== actor.id) return err('Forbidden');
  if (expense.kind !== 'submitted') return err('InvalidState');
  const checked = checkVersion(loaded);
  return checked.ok ? ok({ ...loaded, expense }) : checked;
}).then('withdraw', ({ expense, actor, request }): Result<Change, never> =>
  ok({ expense: { ...details(expense), kind: 'withdrawn', withdrawnBy: actor.id, previous: expense }, request }));
