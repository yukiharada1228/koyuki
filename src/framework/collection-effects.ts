import * as Effect from 'effect/Effect';
import { runPromise } from './effect-runtime.js';
import { ok, err, type Result } from './result.js';
/** Explicit bounded IO collection. Domain failures are collected; defects stop new work.
 * Already-started effects finish before the defect is rethrown. No implicit retry/rollback.
 */
export function collectEffects<I, O, E>(perform: (item: I, index: number) => Promise<Result<O, E>>, options: { readonly concurrency: number }) {
  const concurrency = options.concurrency;
  if (!Number.isSafeInteger(concurrency) || concurrency < 1) throw new RangeError('InvalidEffectConcurrency');
  return async (input: readonly I[]): Promise<Result<readonly O[], readonly { readonly index: number; readonly error: E }[]>> => {
    const results = await runPromise(Effect.forEach([...input], (item, index) =>
      Effect.promise(() => perform(item, index)).pipe(Effect.uninterruptible), { concurrency }));
    const values: O[] = [], failures: { readonly index: number; readonly error: E }[] = [];
    results.forEach((result, index) => {
      if (result.ok) values[index] = result.value;
      else failures.push(Object.freeze({ index, error: result.error }));
    });
    return failures.length ? err(Object.freeze(failures)) : ok(Object.freeze(values));
  };
}
