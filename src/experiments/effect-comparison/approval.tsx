/** @jsx h */
import { validateApproval, type Loaded, type AuthorizedApproval, type Actor } from '../../expenses/domain.js';
import { h, useContext, defineOperation, defineResource, Operation } from '../../framework/authoring.js';
import { ExpenseRepositoryContext, ActorContext, useActor, useExpenseSave, expenseContext, type ExpenseRepository } from '../react-business/expense.js';
import { BudgetPolicyContext, approveWithBudgetPolicy, type BudgetPolicyRepository } from '../react-business/expense-budget.js';
import { ReplayExpenseRepositoryContext, type ReplayExpenseRepository, type ApprovalRequest, expenseChanged } from '../react-business/expense-replay.js';
import { emit } from '../../framework/authoring.js';
import { ok } from '../../framework/index.js';
import type { Change } from '../../expenses/domain.js';
import type { BusinessResource } from '../../framework/authoring.js';
// Resource dependencies preserve authorization before the policy I/O. Pure rules
// are shared with the former Process; no nested runner or Effect in the domain.
function withBudget<I, E>(loaded: BusinessResource<I, Loaded, E>) {
  const authorized = defineResource('authorize-approval', { needs: { loaded }, useLoad: () => ({ loaded }: { loaded: Loaded }) => validateApproval(loaded) });
  return defineResource('read-budget-policy', { needs: { authorized }, useLoad: () => {
    const policies = useContext(BudgetPolicyContext);
    return async ({ authorized }: { authorized: AuthorizedApproval }) => {
      const policy = await policies.read(authorized);
      return policy.ok ? ok({ ...authorized, budget: policy.value }) : policy;
    };
  } });
}
const budgetContext = withBudget(expenseContext);
export const effectBudgetApproval = defineOperation('expense.effect-approval.v1', {
  needs: budgetContext, execute: approveWithBudgetPolicy, useSave: useExpenseSave,
});
// This policy-bearing operation has a stable receipt namespace distinct from plain approval.
function budgetIdentity(request: ApprovalRequest, actor: Actor) {
  return { ...request, requestId: JSON.stringify(['expense.effect-budget-replay.v1', request.requestId]), actor, operation: 'approve' as const };
}
const replayContext = defineResource('budget-expense-context', () => {
  const repository = useContext(ReplayExpenseRepositoryContext), actor = useActor();
  return (request: ApprovalRequest) => repository.load(request.input, actor);
});
export const replayedBudgetApproval = defineOperation('expense.effect-budget-replay.v1', {
  needs: withBudget(replayContext), execute: approveWithBudgetPolicy,
  emits: [emit(expenseChanged, (change: Change) => ({ id: change.next.id }))],
  useSave: () => { const repository = useContext(ReplayExpenseRepositoryContext), actor = useActor();
    return (change: Change, request: ApprovalRequest, events: Parameters<ReplayExpenseRepository['saveRequest']>[2]) => repository.saveRequest(budgetIdentity(request, actor), change, events);
  },
  useReplay: () => { const repository = useContext(ReplayExpenseRepositoryContext), actor = useActor(); return {
    lookup: (request: ApprovalRequest) => repository.receipt(budgetIdentity(request, actor)),
    resolveAfter: (error: { kind: string } | string) => typeof error === 'object' && ['SaveConflict', 'InvalidState', 'RepositoryUnavailable'].includes(error.kind),
  }; },
});
export function EffectExpenses({ repository, policies, actor }: { repository: ExpenseRepository; policies: BudgetPolicyRepository; actor: Actor }) {
  return <ExpenseRepositoryContext.Provider value={repository}><BudgetPolicyContext.Provider value={policies}>
    <ActorContext.Provider value={actor}><Operation operation={effectBudgetApproval} /></ActorContext.Provider>
  </BudgetPolicyContext.Provider></ExpenseRepositoryContext.Provider>;
}
