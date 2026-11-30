import { approveExpense, type Loaded } from './domain.js';

/** Inspect runs the workflow once; capture records only the selected projection. */
export function inspectApproval(input: Loaded) {
  return approveExpense.inspect(input, {
    input: (_value, step) => ({ stage: step }),
    result: result => result.ok ? 'accepted' : 'rejected',
  });
}
