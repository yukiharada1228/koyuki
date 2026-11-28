/** @jsx h */
import { type Workflow, type Result, type Receipt, type Execution } from 'koyuki';
import { h, createContext, useContext, defineResource, defineOperation, defineEvent, emit, Operation, Fragment, createApplication, type EventEnvelope } from 'koyuki/experimental';
import { submitExpense, approveExpense, returnExpense, type Actor, type Expense, type Request, type Loaded, type Change, type RuleError } from './domain.js';
export type StorageError = 'Missing' | 'Conflict' | 'IdempotencyConflict' | 'StorageUnavailable' | 'CorruptStorage';
export interface ExpenseRepository {
  load(request: Request, actor: Actor): Promise<Result<Loaded, StorageError>>;
  lookup(operation: string, request: Request, actor: Actor): Promise<Result<Receipt<Expense>, StorageError>>;
  save(operation: string, change: Change, request: Request, actor: Actor, events: readonly EventEnvelope[]): Promise<Result<Execution<Expense>, StorageError>>;
}
export const Expenses = createContext<ExpenseRepository>();
export const Actors = createContext<Actor>();
export const expenseChanged = defineEvent<Expense>('expense.changed.v1', { external: true });
const currentExpense = defineResource('expense.current', () => {
  const repository = useContext(Expenses), actor = useContext(Actors);
  return (input: Request) => repository.load(input, actor);
});
// This local helper removes repeated needs/save/replay declarations. It is not
// another framework API. Stable operation names are written once per operation.
function expenseOperation(name: string, execute: Workflow<Loaded, Change, RuleError>) {
  return defineOperation(name, {
    needs: currentExpense, execute,
    emits: [emit(expenseChanged, (change: Change) => change.next)],
    useSave: () => {
      const repository = useContext(Expenses), actor = useContext(Actors);
      return (change: Change, request: Request, events: readonly EventEnvelope[]) => repository.save(name, change, request, actor, events);
    },
    useReplay: () => {
      const repository = useContext(Expenses), actor = useContext(Actors);
      return { lookup: (request: Request) => repository.lookup(name, request, actor),
        resolveAfter: (error: StorageError | RuleError) => error === 'Conflict' || error === 'InvalidState' || error === 'StorageUnavailable' };
    },
  });
}
export const submission = expenseOperation('expense.submit.v1', submitExpense);
export const approval = expenseOperation('expense.approve.v1', approveExpense);
export const sendBack = expenseOperation('expense.return.v1', returnExpense);
function ExpenseBusiness() {
  return <Fragment><Operation operation={submission} /><Operation operation={approval} /><Operation operation={sendBack} /></Fragment>;
}
export function createExpenseApp(repository: ExpenseRepository, actor: Actor) {
  return createApplication(<Expenses.Provider value={repository}><Actors.Provider value={actor}><ExpenseBusiness /></Actors.Provider></Expenses.Provider>);
}
