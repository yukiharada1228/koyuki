import { bindMutation, type Result } from 'koyuki';
import { submit } from './react-server-domain.js';
import type { Change, Saved } from './submission-reference-domain.js';

export function createSubmissionMutation(save: (change: Change) => Promise<Result<Saved, 'SaveFailed'>>) {
  return bindMutation({ operation: 'expense.submit.v1', workflow: submit, save });
}
