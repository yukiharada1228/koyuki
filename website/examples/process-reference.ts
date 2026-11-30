import { process, bindMutation } from 'koyuki';
import { submit } from './react-server-domain.js';
import { checkBudget } from './submission-reference-domain.js';
import type { Request, SubmissionPorts } from './submission-reference-ports.js';

export function createBudgetedSubmission(ports: SubmissionPorts) {
  const write = bindMutation({
    operation: 'expense.submit-budgeted.v1',
    workflow: checkBudget,
    save: change => ports.save(change),
  });
  return process<Request>()
    .effect('expense.load', request => ports.load(request))
    .through(submit)
    .effect('budget.load', change => ports.budget(change), 'budget')
    .commit(write);
}
