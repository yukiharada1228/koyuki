import { receiptProgram } from './receipt-program.js';
import type { OperationExecutionOptions } from './execution-control.js';
import * as Effect from 'effect/Effect';
import * as Exit from 'effect/Exit';
import * as Cause from 'effect/Cause';
import { domainResult } from './effect-runtime.js';
import { ok, type Result } from './result.js';
import type { ReplayTrace } from './replay.js';
import type { Trace } from './workflow.js';
import type { OperationInvocation, OperationMetadata } from './operation-contract.js';
function execution(value: unknown): import('./replay.js').Execution<unknown> {
  if (value && typeof value === 'object' && 'kind' in value && (value.kind === 'committed' || value.kind === 'replayed') && 'value' in value) return { kind: value.kind, value: value.value };
  throw new TypeError('ReplayCommitRequiresExecutionEnvelope');
}
/** Effect owns interruption, Scope and phase sequencing. Koyuki interprets declarations. */
export interface ExecutionScopeOptions { readonly acquire?: () => Promise<() => void | Promise<void>> }
/** @internal */
export async function runOperation(definition: OperationMetadata, input: unknown, invocation: OperationInvocation, control: OperationExecutionOptions | undefined, options: ExecutionScopeOptions = {}) {
      let commitStarted = false, request = input;
      const replayTrace: ReplayTrace[] = [];
      let attempt: { result: Result<unknown, unknown>; trace: readonly Trace[] | null; plan: unknown } | null = null;
      const command = Effect.gen(function* () {
        const context = yield* invocation.load(request);
        const next = yield* invocation.calculate(context);
        return yield* Effect.suspend(() => {
          commitStarted = true; return invocation.commit(next, request);
        }).pipe(Effect.uninterruptible);
      });
      const program = Effect.gen(function* () {
        if (options.acquire) yield* Effect.acquireRelease(Effect.promise(options.acquire), release => Effect.promise(async () => { await release(); }));
        if (definition.snapshotInput) {
          const snapshot = yield* Effect.sync(() => invocation.snapshot(input));
          if (definition.replay) replayTrace.push({ kind: 'snapshot', status: snapshot.ok ? 'ok' : 'error' });
          if (!snapshot.ok) return snapshot;
          request = snapshot.value;
        }
        if (!definition.replay) return yield* domainResult(command);
        const report = yield* receiptProgram({
          trace: replayTrace,
          lookup: phase => invocation.lookup(request, phase),
          command: () => domainResult(command).pipe(Effect.map(result => ({
            result: result.ok ? ok(execution(result.value)) : result,
            trace: [...invocation.details.trace], plan: invocation.details.plan,
          }))),
          resolveAfter: error => invocation.resolveAfter(error),
        });
        attempt = report.attempt;
        return report.result;
      }).pipe(Effect.scoped, Effect.withSpan(definition.name));
      const exit = await Effect.runPromiseExit(program, { signal: control?.signal });
      if (Exit.isFailure(exit)) {
        if (Cause.hasInterruptsOnly(exit.cause)) return invocation.interrupted(commitStarted, control?.signal?.reason);
        throw Cause.squash(exit.cause);
      }
      return definition.replay ? { result: exit.value, trace: replayTrace, attempt } : { result: exit.value, trace: invocation.details.trace, plan: invocation.details.plan };
}
