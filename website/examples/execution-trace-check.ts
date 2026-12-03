import { ok, err, type Result, type ExecutionEvent } from 'koyuki';
import { observeApproval } from './execution-trace-reference.js';
export async function verifyExecutionTrace() {
  let saves = 0;
  const observed = observeApproval(async amount => { saves++; return ok(amount); });
  const events: ExecutionEvent[] = [];
  const stop = observed.subscribe(event => { events.push(event); });
  const accepted: Result<number, 'InvalidAmount' | 'StorageUnavailable'> = await observed.run(1200, { executionId: 'approval-1' });
  const rejected = await observed.run(-1, { executionId: 'approval-2' });
  stop();
  if (!accepted.ok || accepted.value !== 1200 || rejected.ok || rejected.error !== 'InvalidAmount' || saves !== 1) throw Error('Trace changed execution');
  if (!events.some(event => event.step === 'validate-amount' && event.executionId === 'approval-1')) throw Error('Missing internal trace');
  if (false) {
    // @ts-expect-error operation input remains number
    observed.run('raw', { executionId: 'invalid' });
    // @ts-expect-error the inferred error union cannot be discarded
    const wrong: Result<number, never> = rejected;
    void wrong;
  }
  const failed = observeApproval(async () => err('StorageUnavailable'));
  const saved = await failed.runDetailed(1, { executionId: 'failure' });
  if (saved.result.ok || saved.result.error !== 'StorageUnavailable') throw Error('Storage result lost');
}
