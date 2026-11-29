/** @jsx h */
import { workflow, type Result } from '../../framework/index.js';
import { validateApproval, approve, validateSubmission, submit, type Actor, type Input, type Loaded, type Change } from '../../expenses/domain.js';
import { h, createContext, useContext, useResources, defineOperation, Operation, defineResource } from '../../framework/authoring.js';

// Independently callable pure business calculation. No hooks or repository needed.
export const submitExpense = workflow('validate-submission', validateSubmission).then('submit', submit);
export const approveExpense = workflow('authorize-approval', validateApproval).then('approve', approve);
export interface ExpenseRepository {
  load(input: Input, actor: Actor): Promise<Result<Loaded, 'LoadFailed'>>;
  save(change: Change): Promise<Result<Change, 'SaveFailed'>>;
}
export const ExpenseRepositoryContext = createContext<ExpenseRepository>();
export const ActorContext = createContext<Actor>();
export function useActor() { return Object.freeze({ ...useContext(ActorContext) }); }
export const expenseContext = defineResource('expense-context', () => {
  const expenses = useContext(ExpenseRepositoryContext), actor = useActor();
  return (input: Input) => expenses.load(input, actor);
});
// Resolve the Repository inside each Provider scope; retain its receiver when saving.
export function useExpenseSave() {
  const expenses = useContext(ExpenseRepositoryContext);
  return (change: Change) => expenses.save(change);
}
function useExpenseOperation() {
  return { load: useResources(expenseContext), save: useExpenseSave() };
}
export const submission = defineOperation('expense.submit.v1', () => ({
  ...useExpenseOperation(), execute: submitExpense,
}));
export const approval = defineOperation('expense.approve.v1', () => ({
  ...useExpenseOperation(), execute: approveExpense,
}));
export function ApproveExpense() {
  return <Operation operation={approval} />;
}
export function Expenses({ repository, actor }: { repository: ExpenseRepository; actor: Actor }) {
  return <ExpenseRepositoryContext.Provider value={repository}>
    <ActorContext.Provider value={actor}><ApproveExpense /></ActorContext.Provider>
  </ExpenseRepositoryContext.Provider>;
}
