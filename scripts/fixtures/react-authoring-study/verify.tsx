import { createServerRoot } from 'koyuki/react-server';
import { approval, submission } from '../expenses/application.js';
import { actor, request, value } from '../expenses/lesson.js';
import { MemoryExpenses } from '../expenses/repository.js';
import { preview, previewSubmission, StudyApplication } from './extension.js';
import type { Change, Expense, Loaded, SubmissionError } from '../expenses/domain.js';
import type { Evaluation } from 'koyuki/core';

export async function verifyAuthoringStudy() {
  const employee = actor('study-employee', 'employee'), manager = actor('study-manager', 'manager');
  const input = request('study-expense', 'study-submit', 1);
  const expense: Expense = { id: input.id, owner: employee.id, manager: manager.id,
    kind: 'draft', version: 1, amount: 3000, purpose: 'Customer visit' };
  const repository = new MemoryExpenses([expense]);
  const delivered: string[] = [];
  const notify = async (event: { id: string }) => { delivered.push(event.id); };
  // A business function remains callable before any React root is constructed.
  const direct: Evaluation<Change, SubmissionError> = previewSubmission({ expense, request: input, actor: employee, approvalLimit: 2000 });
  if (!direct.result.ok || direct.trace.length !== 2) throw new Error('Independent preview failed');
  const ownerRoot = createServerRoot(), managerRoot = createServerRoot();
  try {
    await ownerRoot.renderAsync(<StudyApplication repository={repository} actor={employee} notify={notify} approvalLimit={2000} />);
    await managerRoot.renderAsync(<StudyApplication repository={repository} actor={manager} notify={notify} approvalLimit={2000} />);
    if (Object.values(repository.counts).some(count => count !== 0)) throw new Error('Rendering performed business I/O');
    const [owner, other] = await Promise.all([
      ownerRoot.execute(preview, { expense, request: input }),
      managerRoot.execute(preview, { expense, request: input }),
    ]);
    if (!owner.result.ok || owner.result.value.expense.kind !== 'submitted' || other.result.ok || other.result.error !== 'Forbidden')
      throw new Error('Preview actor scopes mixed');
    if (Object.values(repository.counts).some(count => count !== 0) || delivered.length) throw new Error('Preview performed business I/O');
    value(await ownerRoot.execute(submission, input));
    const denied = await managerRoot.execute(approval, request('study-expense', 'study-denied', 2));
    if (denied.result.ok || denied.result.error !== 'ApprovalLimit' || repository.counts.saves !== 1)
      throw new Error('Configured approval policy failed');
    await managerRoot.renderAsync(<StudyApplication repository={repository} actor={manager} notify={notify} approvalLimit={5000} />);
    const approved = value(await managerRoot.execute(approval, request('study-expense', 'study-approved', 2)));
    if (approved.kind !== 'approved' || approved.approvedBy !== manager.id || Number(repository.counts.saves) !== 2 || delivered.length !== 2)
      throw new Error('Updated policy failed');
    const replay = await managerRoot.execute(approval, request('study-expense', 'study-approved', 2));
    if (!replay.result.ok || replay.result.value.kind !== 'replayed' || Number(repository.counts.saves) !== 2)
      throw new Error('Composition changed the replay contract');
    return { saves: repository.counts.saves, delivered: delivered.length, policy: [2000, 5000] };
  } finally {
    await Promise.all([ownerRoot.unmountAsync(), managerRoot.unmountAsync()]);
  }
}

// This module is checked again against generated declarations by the package consumer.
export function previewFromDeclaration(root: ReturnType<typeof createServerRoot>, input: Loaded) {
  if (false) {
    // @ts-expect-error ActorId is not ExpenseId in the operation input
    root.execute(preview, { ...input, request: { ...input.request, id: input.actor.id } });
    // @ts-expect-error a preview needs both the expense and its request
    root.execute(preview, { expense: input.expense });
  }
  return root.execute(preview, input);
}
