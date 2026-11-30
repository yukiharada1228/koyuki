import { ok, err, type Result, type Receipt, type Execution } from 'koyuki';
import { createReplayableSubmission, type SubmissionBoundary, type SubmissionReceipt, type CommitError } from './replay-reference.js';

export async function verifyReplayReference() {
  const input = { id: 'expense-1', requestId: 'submission-1' };
  const value: SubmissionReceipt = { id: input.id, version: 2 };
  function fixture(cached: boolean, failure?: CommitError, lookupFailure = false, persisted = true) {
    const calls = { lookup: 0, commit: 0 };
    const boundary: SubmissionBoundary = {
      async lookup(): Promise<Result<Receipt<SubmissionReceipt>, 'LookupUnavailable'>> {
        calls.lookup++;
        return lookupFailure ? err('LookupUnavailable') : cached ? ok({ kind: 'found', value }) : ok({ kind: 'missing' });
      },
      async commit(): Promise<Result<Execution<SubmissionReceipt>, CommitError>> {
        calls.commit++;
        cached = persisted;
        return failure ? err(failure) : ok({ kind: 'committed', value });
      },
    };
    return { operation: createReplayableSubmission(boundary), calls };
  }
  const normal = fixture(false), first = await normal.operation.runDetailed(input);
  if (!first.result.ok || first.result.value.kind !== 'committed' || normal.calls.commit !== 1 ||
    first.attempt === null) throw Error('Initial replay boundary did not commit once');
  const repeated = await normal.operation.runDetailed(input);
  if (!repeated.result.ok || repeated.result.value.kind !== 'replayed' || repeated.attempt !== null ||
    normal.calls.commit !== 1) throw Error('Receipt replay repeated the command');
  for (const error of ['Conflict', 'CommitUnknown'] as const) {
    const recovered = fixture(false, error), report = await recovered.operation.runDetailed(input);
    if (!report.result.ok || report.result.value.kind !== 'replayed' || report.result.value.value.version !== 2 ||
      recovered.calls.commit !== 1 || recovered.calls.lookup !== 2 || report.attempt?.result.ok !== false ||
      report.attempt.result.error !== error || !report.trace.some(step => step.kind === 'lookup' && step.phase === 'after-error'))
      throw Error('Receipt recovery lost its original failed attempt or repeated the command');
  }
  const unresolved = fixture(false, 'CommitUnknown', false, false);
  const unknown = await unresolved.operation.run(input);
  if (unknown.ok || unknown.error !== 'CommitUnknown' || unresolved.calls.commit !== 1 || unresolved.calls.lookup !== 2)
    throw Error('A missing receipt caused a second command execution');
  const unavailable = fixture(false, undefined, true), rejected = await unavailable.operation.run(input);
  if (rejected.ok || rejected.error !== 'LookupUnavailable' || unavailable.calls.commit !== 0)
    throw Error('Lookup failure was treated as a missing receipt');
  const defect = Error('Driver defect');
  const broken = createReplayableSubmission({ lookup: async () => ok({ kind: 'missing' }), commit: async () => { throw defect; } });
  let original = false;
  try { await broken.run(input); } catch (cause) { original = cause === defect; }
  if (!original) throw Error('Driver exception became a business error');
}
