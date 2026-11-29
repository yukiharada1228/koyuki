/** @jsx h */
import { err, ok } from '../../framework/index.js';
import { h, Fragment, createContext, useContext, defineEvent, emit, defineOperation, Operation, On } from '../../framework/authoring.js';
import { restoreExpense, type Actor, type ExpenseState } from '../../expenses/domain.js';
import { budgetedSubmission, budgetedApproval, budgetedReturn, budgetedEdit, parseRequest, type Action, type Request, type BudgetChange, type DomainError } from './domain.js';
import type { Repository, StorageError, Identity } from './repository.js';
export const Expenses = createContext<Repository>();
export const ActorContext = createContext<Actor>();
export const expenseChanged = defineEvent<ExpenseState>('expense-budget.changed.v1', { decode: restoreExpense });
// One ordinary Hook owns the request boundary; no Resource is needed for a single load.
function useExpenseOperation<A extends Action>(action: A) {
  const repository = useContext(Expenses);
  const identity: Identity = { action, actor: Object.freeze({ ...useContext(ActorContext) }) };
  return {
    load: (input: Request<A>) => {
      const parsed = parseRequest(action, input);
      return parsed.ok ? repository.load(parsed.value, identity.actor) : Promise.resolve(parsed);
    },
    emits: [emit(expenseChanged, (change: BudgetChange) => change.expense.next)],
    save: (change: BudgetChange, request: Request<A>, events: Parameters<Repository['save']>[3]) => repository.save(change, request, identity, events),
    replay: {
      lookup: (input: Request<A>) => {
        const parsed = parseRequest(action, input);
        return parsed.ok ? repository.receipt(parsed.value, identity) : Promise.resolve(parsed);
      },
      resolveAfter: (error: DomainError | StorageError) => error.kind === 'Conflict' || error.kind === 'StorageFailed',
    },
  };
}
export const submission = defineOperation('expense-budget.submit.v1', () => ({ ...useExpenseOperation('submit'), execute: budgetedSubmission }));
export const approval = defineOperation('expense-budget.approve.v1', () => ({ ...useExpenseOperation('approve'), execute: budgetedApproval }));
export const correction = defineOperation('expense-budget.return.v1', () => ({ ...useExpenseOperation('return'), execute: budgetedReturn }));
export const editing = defineOperation('expense-budget.edit.v1', () => ({ ...useExpenseOperation('edit'), execute: budgetedEdit }));
const operations = { submission, approval, correction, editing };
export function ExpenseBusiness({ repository }: { repository: Repository }) {
  return <Expenses.Provider value={repository}><Fragment>
    {Object.values(operations).map(operation => <Operation operation={operation} />)}
  </Fragment></Expenses.Provider>;
}
export interface Sink { send(expense: ExpenseState): Promise<ReturnType<typeof ok<null>> | ReturnType<typeof err<'Unavailable'>>> }
const Notifications = createContext<Sink>();
export const notification = defineOperation('expense-budget.notify.v1', () => {
  const sink = useContext(Notifications);
  return { load: async (input: ExpenseState) => ok(input), execute: (input: ExpenseState) => ok(input), save: (expense: ExpenseState) => sink.send(expense) };
});
export function ExpenseNotifications({ sink }: { sink: Sink }) { return <Notifications.Provider value={sink}><On event={expenseChanged} operation={notification} /></Notifications.Provider>; }
