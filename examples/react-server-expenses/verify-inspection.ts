import { inspectApprovalExample } from './inspection-example.js';

export function verifyExpenseInspection() {
  const acceptedExample = inspectApprovalExample('manager');
  const { evaluation: accepted } = acceptedExample;
  if (!accepted.result.ok || accepted.result.value.expense.kind !== 'approved'
    || accepted.trace.map(entry => entry.step).join(',') !== 'authorize-approval,approve'
    || accepted.observations.length !== 2) throw Error('Approval inspection failed');
  const deniedExample = inspectApprovalExample('owner');
  const { evaluation: denied } = deniedExample;
  if (denied.result.ok || denied.result.error !== 'Forbidden'
    || denied.trace.length !== 1 || denied.trace[0]?.status !== 'error'
    || denied.observations[0]?.result !== 'rejected') throw Error('Inspection did not stop on failure');
  if ([acceptedExample.input, deniedExample.input].some(input => input.expense.kind !== 'submitted' || input.expense.version !== 2))
    throw Error('Inspection mutated input');
  return { accepted, denied };
}
