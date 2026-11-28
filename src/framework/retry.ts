import * as Effect from 'effect/Effect';
import * as Exit from 'effect/Exit';
import * as Cause from 'effect/Cause';
import { fromDomainResult } from './effect-runtime.js';
import { snapshotData } from './snapshot.js';
import { err, type Result } from './result.js';

export type RetryDecision = { readonly kind: 'stop' } | {
  readonly kind: 'retry';
  /** Host assertion about this failed attempt, not an inference from its error name. */
  readonly safety: 'not-applied' | 'idempotent';
  readonly delayMs: number;
};
export interface RetryAttempt { readonly attempt: number; readonly signal?: AbortSignal }
export type RetryFailure<E> = { readonly kind: 'RetryInputNotCloneable' } | {
  readonly kind: 'RetryInterrupted'; readonly attempts: number; readonly lastError?: E;
};
/** Explicit retries for request DTOs. Exceptions reject; only classified Result errors retry.
 * The host must provide actual no-effect/idempotency guarantees (e.g. atomic receipts).
 */
export function retryEffect<I, O, E>(effect: (input: I, execution: RetryAttempt) => Promise<Result<O, E>>, policy: {
  readonly maxAttempts: number;
  readonly decide: (error: NoInfer<E>, execution: RetryAttempt) => RetryDecision;
}) {
  const maxAttempts = policy.maxAttempts, decide = policy.decide.bind(policy);
  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1) throw new RangeError('InvalidRetryAttempts');
  return async (input: I, options: { readonly signal?: AbortSignal } = {}): Promise<Result<O, E | RetryFailure<E>>> => {
    const signal = options.signal;
    if (signal?.aborted) return err({ kind: 'RetryInterrupted', attempts: 0 });
    let request: I;
    try { request = snapshotData(input); } catch { return err({ kind: 'RetryInputNotCloneable' }); }
    let attempts = 0;
    let last: Result<O, E> | undefined;
    const attempt = Effect.suspend(() => {
      const execution = Object.freeze({ attempt: ++attempts, signal });
      // An opaque adapter may have committed. Await its response even if the
      // retry scope is interrupted; never hide an acknowledged success.
      return Effect.promise(async () => { last = await effect(snapshotData(request), execution); return last; }).pipe(
        Effect.flatMap(fromDomainResult), Effect.uninterruptible);
    });
    const program = Effect.retry(attempt, {
      times: maxAttempts - 1,
      while: (error: E) => Effect.suspend(() => {
        if (signal?.aborted || attempts >= maxAttempts) return Effect.succeed(false);
        const decision = decide(error, Object.freeze({ attempt: attempts, signal }));
        if (decision.kind === 'stop') return Effect.succeed(false);
        if (decision.kind !== 'retry' || !['not-applied', 'idempotent'].includes(decision.safety) ||
          !Number.isSafeInteger(decision.delayMs) || decision.delayMs < 0 || decision.delayMs > 2147483647) throw new TypeError('InvalidRetryDecision');
        return Effect.sleep(decision.delayMs).pipe(Effect.as(true));
      }),
    });
    const exit = await Effect.runPromiseExit(program, { signal });
    if (last?.ok) return last;
    if (Exit.isFailure(exit)) {
      if (Cause.hasInterruptsOnly(exit.cause)) return err({ kind: 'RetryInterrupted', attempts, ...(last && !last.ok ? { lastError: last.error } : {}) });
      if (Cause.hasDies(exit.cause)) throw Cause.squash(exit.cause);
      if (last) return last;
    }
    throw new Error('RetryAttemptMissing');
  };
}
