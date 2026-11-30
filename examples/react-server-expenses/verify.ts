import { runExpenseLesson, value } from './lesson.js';

/** Verifies the same scenario shown in the documentation. */
export async function verifyExpenseLesson() {
  const { saves, delivered, submitted, secondSubmitted, approved, withdrawn, replay, denied, employee, manager } = await runExpenseLesson();
  if (submitted.kind !== 'submitted' || secondSubmitted.kind !== 'submitted') throw new Error('Submission failed');
  if (approved.kind !== 'approved' || approved.approvedBy !== manager.id) throw new Error('Approval failed');
  if (withdrawn.kind !== 'withdrawn' || withdrawn.previous.version !== 2 || withdrawn.withdrawnBy !== employee.id)
    throw new Error('Withdrawal history was lost');
  if (!replay.result.ok || replay.result.value.kind !== 'replayed' || value(replay).version !== 2 || replay.attempt !== null)
    throw new Error('Replay changed the original response');
  if (denied.result.ok || denied.result.error !== 'Forbidden') throw new Error('Authorization bypassed');
  if (saves !== 4 || delivered !== 4) throw new Error('Unexpected duplicate save or notification');
  return { saves, delivered, approved, withdrawn };
}
