/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { createServerRoot } from 'koyuki/react-server';
import { ExpenseService, approval } from './application.js';
import { MemoryExpenses } from './repository.js';
import { actor, request } from './lesson.js';

/** Each call uses fresh teaching data and one authenticated manager's root. */
export async function approveWithLimit(approvalLimit: number) {
  const manager = actor('manager-1', 'manager');
  const input = request('policy-expense', 'approve-policy', 1);
  const repository = new MemoryExpenses([{
    id: input.id, owner: actor('employee-1', 'employee').id, manager: manager.id,
    amount: 3000, purpose: 'Customer visit', version: 1, kind: 'submitted',
  }]);
  let notifications = 0;
  const app = createServerRoot();
  try {
    await app.renderAsync(<ExpenseService repository={repository} actor={manager}
      approvalLimit={approvalLimit} notify={async () => { notifications++; }} />);
    const report = await app.execute(approval, input);
    return { result: report.result, saves: repository.counts.saves, notifications };
  } finally {
    await app.unmountAsync();
  }
}
