import * as v from 'valibot';
import { workflow, ok, err, type Result } from 'koyuki';

const identifier = v.pipe(v.string(), v.regex(/^[a-zA-Z0-9_-]{1,80}$/));
export const ExpenseId = v.pipe(identifier, v.brand('ExpenseId'));
export const ActorId = v.pipe(identifier, v.brand('ActorId'));
export const ActorSchema = v.object({ id: ActorId });
export type Actor = v.InferOutput<typeof ActorSchema>;
const money = v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(Number.MAX_SAFE_INTEGER));
export const ApprovalPolicySchema = v.variant('kind', [
  v.strictObject({ kind: v.literal('manager-only') }),
  v.strictObject({ kind: v.literal('manager-and-finance'), threshold: money, financeApprover: ActorId }),
]);
export type ApprovalPolicy = v.InferOutput<typeof ApprovalPolicySchema>;
export const managerOnlyPolicy: ApprovalPolicy = Object.freeze({ kind: 'manager-only' });
const route = v.variant('kind', [
  v.strictObject({ kind: v.literal('manager-only') }),
  v.strictObject({ kind: v.literal('manager-and-finance'), financeApprover: ActorId }),
]);
const approval = v.variant('kind', [
  v.strictObject({ kind: v.literal('manager-only') }),
  v.strictObject({ kind: v.literal('manager-and-finance'), managerApprovedBy: ActorId }),
]);
const version = v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(Number.MAX_SAFE_INTEGER - 1));
export const RequestSchema = v.strictObject({
  id: ExpenseId, requestId: v.pipe(identifier, v.brand('RequestId')), expectedVersion: version,
  reason: v.optional(v.pipe(v.string(), v.maxLength(1000)), ''),
});
export type Request = v.InferOutput<typeof RequestSchema>;
const details = { id: ExpenseId, owner: ActorId, manager: ActorId, amount: money, purpose: v.pipe(v.string(), v.minLength(1), v.maxLength(1000)), version: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(Number.MAX_SAFE_INTEGER)) };
export const ExpenseSchema = v.variant('kind', [
  v.strictObject({ ...details, kind: v.literal('draft') }),
  v.strictObject({ ...details, kind: v.literal('submitted'), route }),
  v.strictObject({ ...details, kind: v.literal('approved'), approvedBy: ActorId, approval }),
  v.strictObject({ ...details, kind: v.literal('returned'), returnedBy: ActorId, reason: v.pipe(v.string(), v.minLength(1), v.maxLength(1000)) }),
  v.strictObject({ ...details, kind: v.literal('manager-approved'), managerApprovedBy: ActorId, financeApprover: ActorId }),
]);
export type Expense = v.InferOutput<typeof ExpenseSchema>;
export type ManagerApproved = Extract<Expense, { kind: 'manager-approved' }>;
export type Approved = Extract<Expense, { kind: 'approved' }>;
export interface Loaded<S extends Expense = Expense> { readonly expense: S; readonly actor: Actor; readonly request: Request }
export interface Change<S extends Expense = Expense> { readonly next: S; readonly expectedVersion: number }
export type RuleError = 'Forbidden' | 'InvalidState' | 'ReasonRequired' | 'InvalidApprovalPolicy';
function owner(loaded: Loaded): Result<Loaded, 'Forbidden'> {
  return loaded.expense.owner === loaded.actor.id ? ok(loaded) : err('Forbidden');
}
function manager(loaded: Loaded): Result<Loaded, 'Forbidden'> {
  const { expense, actor } = loaded;
  return expense.manager === actor.id && expense.owner !== actor.id ? ok(loaded) : err('Forbidden');
}
function fields(expense: Expense) {
  const { id, owner, manager, amount, purpose, version } = expense;
  return { id, owner, manager, amount, purpose, version };
}
function change<S extends Expense>(expense: S, expectedVersion: number): Change<S> {
  return { next: { ...expense, version: expectedVersion + 1 }, expectedVersion };
}
// The policy is trusted configuration, captured when submitting. Later approvals
// use the persisted route, so a policy change cannot skip an existing finance gate.
export const submitExpense = workflow('check-owner', ({ loaded, policy }: { loaded: Loaded; policy: ApprovalPolicy }) => {
  const checked = owner(loaded); return checked.ok ? ok({ ...checked.value, policy }) : checked;
}).then('submit', ({ expense, request, policy }): Result<Change<Extract<Expense, { kind: 'submitted' }>>, 'InvalidState' | 'InvalidApprovalPolicy'> => {
  if (expense.kind !== 'draft' && expense.kind !== 'returned') return err('InvalidState');
  if (!v.safeParse(ApprovalPolicySchema, policy).success) return err('InvalidApprovalPolicy');
  const dual = policy.kind === 'manager-and-finance' && expense.amount >= policy.threshold;
  if (dual && (policy.financeApprover === expense.owner || policy.financeApprover === expense.manager)) return err('InvalidApprovalPolicy');
  const selected = dual ? { kind: 'manager-and-finance' as const, financeApprover: policy.financeApprover } : { kind: 'manager-only' as const };
  return ok(change({ ...fields(expense), kind: 'submitted', route: selected }, request.expectedVersion));
});
export const approveExpense = workflow('check-manager', manager).then('approve', ({ expense, actor, request }): Result<Change<ManagerApproved | Approved>, 'InvalidState'> => {
  if (expense.kind !== 'submitted') return err('InvalidState');
  return expense.route.kind === 'manager-only'
    ? ok(change({ ...fields(expense), kind: 'approved', approvedBy: actor.id, approval: { kind: 'manager-only' } }, request.expectedVersion))
    : ok(change({ ...fields(expense), kind: 'manager-approved', managerApprovedBy: actor.id, financeApprover: expense.route.financeApprover }, request.expectedVersion));
});
function finance(loaded: Loaded): Result<Loaded<ManagerApproved>, 'InvalidState' | 'Forbidden'> {
  const { expense, actor } = loaded;
  if (expense.kind !== 'manager-approved') return err('InvalidState');
  return expense.financeApprover === actor.id && actor.id !== expense.owner && actor.id !== expense.manager && actor.id !== expense.managerApprovedBy
    ? ok({ ...loaded, expense }) : err('Forbidden');
}
export const financeApproveExpense = workflow('check-finance', finance).then('finance-approve', ({ expense, actor, request }) =>
  ok(change({ ...fields(expense), kind: 'approved' as const, approvedBy: actor.id,
    approval: { kind: 'manager-and-finance' as const, managerApprovedBy: expense.managerApprovedBy } }, request.expectedVersion)));
export const returnExpense = workflow('check-manager', manager).then('return', ({ expense, actor, request }): Result<Change<Extract<Expense, { kind: 'returned' }>>, 'InvalidState' | 'ReasonRequired'> => {
  if (expense.kind !== 'submitted' && expense.kind !== 'manager-approved') return err('InvalidState');
  const reason = request.reason.trim();
  return reason ? ok(change({ ...fields(expense), kind: 'returned', returnedBy: actor.id, reason }, request.expectedVersion)) : err('ReasonRequired');
});
