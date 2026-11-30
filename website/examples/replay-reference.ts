import { withReplay, type Execution, type Receipt, type Result } from 'koyuki';

export type SubmissionRequest = {
  readonly id: string;
  readonly requestId: string;
};
export type SubmissionReceipt = { readonly id: string; readonly version: number };
export type CommitError = 'Conflict' | 'CommitUnknown';

export interface SubmissionBoundary {
  // The adapter atomically saves domain state and its receipt.
  commit(input: SubmissionRequest): Promise<Result<Execution<SubmissionReceipt>, CommitError>>;
  // Validate the operation, actor and input associated with requestId here.
  lookup(input: SubmissionRequest): Promise<Result<Receipt<SubmissionReceipt>, 'LookupUnavailable'>>;
}

export function createReplayableSubmission(boundary: SubmissionBoundary) {
  return withReplay({ run: (input: SubmissionRequest) => boundary.commit(input) }, {
    lookup: input => boundary.lookup(input),
    resolveAfter: error => error === 'Conflict' || error === 'CommitUnknown',
  });
}
