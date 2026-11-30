import { parseActor, parseRequest, type Request, type Actor } from './domain.js';
import { startExpenseService, submission, approval, withdrawal, type ExpenseReport } from './application.js';
import { MemoryExpenses } from './repository.js';

/** Runs a memory-backed scenario; verification lives in verify.ts. */
export async function runExpenseLesson() {
  const employee = actor('employee-1', 'employee');
  const manager = actor('manager-1', 'manager');
  const first = request('travel-1', 'submit-1', 1);
  const second = request('travel-2', 'submit-2', 1);
  const repository = new MemoryExpenses([first, second].map(input => ({
    id: input.id, owner: employee.id, manager: manager.id, amount: 1200, purpose: 'Customer visit', version: 1, kind: 'draft',
  })));
  const delivered: string[] = [];
  const notify = async (event: { id: string }) => { delivered.push(event.id); };
  const ownerApp = await startExpenseService(repository, employee, notify);
  try {
    const managerApp = await startExpenseService(repository, manager, notify);
    try {
      const submitted = value(await ownerApp.execute(submission, first));
      const approved = value(await managerApp.execute(approval, request('travel-1', 'approve-1', 2)));
      const secondSubmitted = value(await ownerApp.execute(submission, second));
      const withdrawn = value(await ownerApp.execute(withdrawal, request('travel-2', 'withdraw-2', 2)));
      const replay = await ownerApp.execute(submission, first);
      const denied = await ownerApp.execute(approval, request('travel-2', 'unauthorized', 3));
      return { saves: repository.counts.saves, delivered: delivered.length, submitted, secondSubmitted, approved, withdrawn, replay, denied, employee, manager };
    } finally { await managerApp.unmountAsync(); }
  } finally { await ownerApp.unmountAsync(); }
}

// Validate external values before supplying them to typed operations.
export function actor(id: string, role: Actor['role']): Actor {
  const parsed = parseActor({ id, role });
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.value;
}
export function request(id: string, requestId: string, expectedVersion: number): Request {
  const parsed = parseRequest({ id, requestId, expectedVersion });
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.value;
}
export function value(report: ExpenseReport) {
  if (!report.result.ok) throw new Error('Expected success: ' + JSON.stringify(report.result.error));
  return report.result.value.value;
}
