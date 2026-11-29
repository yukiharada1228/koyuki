/** @jsx h */
import { h, workflow, ok, err, createContext, useContext, defineOperation, Operation, createApplication, type Result } from 'koyuki';

type Expense = { readonly kind: 'draft' | 'submitted'; readonly amount: number };
interface Repository {
  load(id: string): Promise<Result<Expense, 'Missing'>>;
  save(expense: Expense): Promise<Result<Expense, never>>;
}
const Expenses = createContext<Repository>();
const submitExpense = workflow('validate', (expense: Expense) =>
  expense.kind === 'draft' && expense.amount > 0 ? ok(expense) : err('InvalidExpense' as const)
).then('submit', expense => ok({ ...expense, kind: 'submitted' as const }));

function useExpenses() {
  const repository = useContext(Expenses);
  return { load: (id: string) => repository.load(id), save: (expense: Expense) => repository.save(expense) };
}
export const submission = defineOperation('expense.submit.v1', () => ({
  ...useExpenses(), execute: submitExpense,
}));
function ExpenseBusiness() {
  return <Operation operation={submission} />;
}
export function createExpenseApp(repository: Repository) {
  return createApplication(<Expenses.Provider value={repository}><ExpenseBusiness /></Expenses.Provider>);
}
export async function demo() {
  let stored: Expense = { kind: 'draft', amount: 1200 };
  const app = createExpenseApp({
    load: async id => id === 'expense-1' ? ok(stored) : err('Missing'),
    save: async expense => { stored = expense; return ok(expense); },
  });
  return app.execute(submission, 'expense-1');
}
