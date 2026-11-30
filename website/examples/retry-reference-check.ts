import { ok, err } from 'koyuki';
import { retryBudgetRead } from './retry-reference.js';

export async function verifyRetryReference() {
  let reads = 0;
  const available = await retryBudgetRead(async () => ++reads < 3 ? err('BudgetUnavailable') : ok(10000))(undefined);
  if (!available.ok || available.value !== 10000 || reads !== 3) throw Error('Retry example did not recover on its third read');

  let forbiddenReads = 0;
  const forbidden = await retryBudgetRead(async () => { forbiddenReads++; return err('Forbidden'); })(undefined);
  if (forbidden.ok || forbidden.error !== 'Forbidden' || forbiddenReads !== 1) throw Error('Authorization failure was retried');

  let unavailableReads = 0;
  const unavailable = await retryBudgetRead(async () => { unavailableReads++; return err('BudgetUnavailable'); })(undefined);
  if (unavailable.ok || unavailable.error !== 'BudgetUnavailable' || unavailableReads !== 3) throw Error('Retry example exceeded its bounded attempts');

  const defect = new Error('Unexpected adapter defect');
  let defectReads = 0;
  try {
    await retryBudgetRead(async () => { defectReads++; throw defect; })(undefined);
    throw Error('Adapter defect was swallowed');
  } catch (error) {
    if (error !== defect || defectReads !== 1) throw Error('Adapter defect was converted or retried');
  }

  const controller = new AbortController(); controller.abort();
  let cancelledReads = 0;
  const cancelled = await retryBudgetRead(async () => { cancelledReads++; return ok(10000); })(undefined, { signal: controller.signal });
  if (cancelled.ok || typeof cancelled.error !== 'object' || cancelled.error.kind !== 'RetryInterrupted' ||
    cancelled.error.attempts !== 0 || cancelledReads !== 0) throw Error('Pre-cancelled read started I/O');
}
