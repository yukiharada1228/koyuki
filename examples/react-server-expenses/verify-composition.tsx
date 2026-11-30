/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { createServerRoot } from 'koyuki/react-server';
import { submission } from './application.js';
import { ExpenseApplication, health } from './composition.js';
import { MemoryExpenses } from './repository.js';
import { actor, request, value } from './lesson.js';

export async function verifyExpenseComposition() {
  const employee = actor('employee', 'employee'), manager = actor('manager', 'manager');
  const input = request('composed-expense', 'composed-submit', 1);
  const repository = new MemoryExpenses([{
    id: input.id, owner: employee.id, manager: manager.id,
    kind: 'draft', amount: 1200, purpose: 'Visit', version: 1,
  }]);
  const app = createServerRoot();
  try {
    await app.renderAsync(<ExpenseApplication repository={repository} actor={employee} notify={async () => {}} />);
    const status = await app.execute(health, undefined);
    if (Object.values(repository.counts).some(count => count !== 0))
      throw new Error('Composition started expense I/O before dispatch');
    const expense = value(await app.execute(submission, input));
    if (status !== 'ready' || expense.kind !== 'submitted' || repository.counts.saves !== 1)
      throw new Error('Composed expense service failed');
    return { status, expense, saves: repository.counts.saves };
  } finally {
    await app.unmountAsync();
  }
}
