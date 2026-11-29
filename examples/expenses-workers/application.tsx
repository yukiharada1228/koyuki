import * as v from 'valibot';
import { ok, type Result, type Receipt, type Execution, createContext, useContext, useResources, defineResource, defineOperation, defineEvent, emit, Operation, createApplication, type EventEnvelope, type OperationIdentity, type BusinessOperation, type OperationReport } from 'koyuki';
import { submitExpense, approveExpense, financeApproveExpense, returnExpense, ApprovalPolicySchema, managerOnlyPolicy, type ApprovalPolicy, type Actor, type Expense, type Request, type Loaded, type Change, type RuleError } from './domain.js';
export type StorageError = 'Missing' | 'Conflict' | 'IdempotencyConflict' | 'StorageUnavailable' | 'CorruptStorage';
export interface ExpenseRepository {
  load(request: Request, actor: Actor): Promise<Result<Loaded, StorageError>>;
  lookup(operation: string, request: Request, actor: Actor): Promise<Result<Receipt<Expense>, StorageError>>;
  save(operation: string, change: Change, request: Request, actor: Actor, events: readonly EventEnvelope[]): Promise<Result<Execution<Expense>, StorageError>>;
}
export const Expenses = createContext<ExpenseRepository>();
export const Actors = createContext<Actor>();
export const ApprovalPolicies = createContext<ApprovalPolicy>();
const configuredPolicy = defineResource('expense.approval-policy', () => {
  const policy = useContext(ApprovalPolicies); return () => ok(policy);
});
export const expenseChanged = defineEvent<Expense>('expense.changed.v2', { external: true });
const currentExpense = defineResource('expense.current', () => {
  const repository = useContext(Expenses), actor = useContext(Actors);
  return (input: Request) => repository.load(input, actor);
});
// A normal custom Hook shares persistence, actor and replay configuration.
// The framework supplies the one declared stable operation name.
function useExpensePersistence({ name }: OperationIdentity) {
  const repository = useContext(Expenses), actor = useContext(Actors);
  return {
    emits: [emit(expenseChanged, (change: Change) => change.next)],
    save: (change: Change, request: Request, events: readonly EventEnvelope[]) => repository.save(name, change, request, actor, events),
    replay: {
      lookup: (request: Request) => repository.lookup(name, request, actor),
      resolveAfter: (error: StorageError | RuleError) => error === 'Conflict' || error === 'InvalidState' || error === 'StorageUnavailable',
    },
  };
}
function useExpenseChange(operation: OperationIdentity) {
  return { ...useExpensePersistence(operation), load: useResources(currentExpense) };
}
export const submission = defineOperation('expense.submit.v2', operation => ({
  ...useExpensePersistence(operation), load: useResources({ loaded: currentExpense, policy: configuredPolicy }), execute: submitExpense,
}));
export const approval = defineOperation('expense.approve.v2', operation => ({
  ...useExpenseChange(operation), execute: approveExpense,
}));
export const sendBack = defineOperation('expense.return.v2', operation => ({
  ...useExpenseChange(operation), execute: returnExpense,
}));
export const financeApproval = defineOperation('expense.finance-approve.v1', operation => ({
  ...useExpenseChange(operation), execute: financeApproveExpense,
}));
// An ordinary component adapter also works with the published alpha.8 JSX types.
function entry<T extends BusinessOperation<never, unknown, unknown, OperationReport<unknown, unknown>>>(operation: T) {
  return { operation, node: <Operation operation={operation} /> };
}
export const expenseOperations = { submit: entry(submission), approve: entry(approval), 'finance-approve': entry(financeApproval), return: entry(sendBack) };
export function selectExpenseOperation(action: string) {
  return Object.entries(expenseOperations).find(([path]) => path === action)?.[1].operation;
}
export function ExpenseBusiness({ policy }: { policy: ApprovalPolicy }) {
  const configured = Object.freeze(v.parse(ApprovalPolicySchema, policy));
  return <ApprovalPolicies.Provider value={configured}>{Object.values(expenseOperations).map(entry => entry.node)}</ApprovalPolicies.Provider>;
}
export function createExpenseApp(repository: ExpenseRepository, actor: Actor, policy: ApprovalPolicy = managerOnlyPolicy) {
  return createApplication(<Expenses.Provider value={repository}><Actors.Provider value={actor}><ExpenseBusiness policy={policy} /></Actors.Provider></Expenses.Provider>);
}
