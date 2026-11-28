import * as Effect from 'effect/Effect';
import { domainResult } from './effect-runtime.js';
import { ok, type Result } from './result.js';
import type { Execution, Receipt, ReplayReport, ReplayTrace } from './replay.js';
/** Receipt policy shared by every entry point. No retry: at most one command and
 * one explicit after-error lookup. Atomicity and identity belong to the adapter.
 */
export function receiptProgram<O, E, RE>(options: {
  readonly lookup: (phase: 'before' | 'after-error') => Effect.Effect<Receipt<O>, RE>;
  readonly command: () => Effect.Effect<NonNullable<ReplayReport<O, E, RE>['attempt']>>;
  readonly resolveAfter: (error: E) => boolean;
  readonly trace: ReplayTrace[];
}): Effect.Effect<ReplayReport<O, E, RE>> {
  return Effect.gen(function* () {
    const { trace } = options;
    let attempt: ReplayReport<O, E, RE>['attempt'] = null;
    const report = (result: Result<Execution<O>, E | RE>): ReplayReport<O, E, RE> => ({ result, trace, attempt });
    const before = yield* domainResult(options.lookup('before'));
    trace.push({ kind: 'lookup', phase: 'before', status: before.ok ? before.value.kind : 'error' });
    if (!before.ok) return report(before);
    if (before.value.kind === 'found') return report(ok({ kind: 'replayed', value: before.value.value }));
    attempt = yield* options.command();
    const result = attempt.result;
    trace.push({ kind: 'command', status: result.ok ? result.value.kind : 'error' });
    if (result.ok) return report(result);
    const resolve = yield* Effect.sync(() => options.resolveAfter(result.error));
    trace.push({ kind: 'resolution', status: resolve ? 'lookup' : 'skip' });
    if (!resolve) return report(result);
    const after = yield* domainResult(options.lookup('after-error'));
    trace.push({ kind: 'lookup', phase: 'after-error', status: after.ok ? after.value.kind : 'error' });
    if (!after.ok) return report(after);
    return report(after.value.kind === 'found' ? ok({ kind: 'replayed', value: after.value.value }) : result);
  });
}
