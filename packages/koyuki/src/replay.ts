import { receiptProgram } from './receipt-program.js';
import * as Effect from 'effect/Effect';
import { runPromise, fromDomainResult, domainResult, retainResult, type EffectExecutable, type EvaluationState } from './effect-runtime.js';
import { inheritDetailed, invokeDetailed, registerDetailed } from './instrumentation.js';
import { observeEffect } from './observation.js';
import type { StageObserver, WorkflowCapture } from './workflow.js';
import { createObservation, type ObservationReport } from './observation.js';
import { registerStructure, structureOf, structureSequence, structureStep, structureBranch, emptyStructure } from './structure.js';
import { snapshotData } from './snapshot.js';
import { err, ok, type Result } from './result.js';
import type { ActionReport } from './action.js';
import type { Trace } from './workflow.js';

/** The adapter must distinguish a new atomic commit from a concurrent winner's receipt. */
export type Execution<O> =
  | { readonly kind: 'committed'; readonly value: O }
  | { readonly kind: 'replayed'; readonly value: O };
export type Receipt<O> = { readonly kind: 'missing' } | { readonly kind: 'found'; readonly value: O };
export interface ReplayBoundary<I, O, E, RE> {
  readonly lookup: (input: I) => Result<Receipt<O>, RE> | Promise<Result<Receipt<O>, RE>>;
  /** Explicitly classify conflict or unknown-commit failures eligible for receipt resolution. */
  readonly resolveAfter: (error: E) => boolean;
}
export type ReplayInputError = { readonly kind: 'ReplayInputNotCloneable' };

export type ReplayTrace =
  | { readonly kind: 'snapshot'; readonly status: 'ok' | 'error' }
  | { readonly kind: 'lookup'; readonly phase: 'before' | 'after-error'; readonly status: 'found' | 'missing' | 'error' }
  | { readonly kind: 'command'; readonly status: 'committed' | 'replayed' | 'error' }
  | { readonly kind: 'resolution'; readonly status: 'lookup' | 'skip' };
export interface ReplayReport<O, E, RE> {
  readonly result: Result<Execution<O>, E | RE | ReplayInputError>;
  readonly trace: readonly ReplayTrace[];
  /** null means not executed; trace:null means executed without command-level instrumentation. */
  readonly attempt: {
    readonly result: Result<Execution<O>, E>;
    readonly trace: readonly Trace[] | null;
    readonly plan: unknown;
  } | null;
}

/** Optional receipt boundary; never retries a command. Unexpected exceptions still reject.
 * run preserves the original run path. runDetailed uses command detail when supplied.
 */
export function withReplay<I, O, E, RE>(command: {
  readonly run: (input: I) => Promise<Result<Execution<O>, E>>;
  readonly runDetailed?: (input: NoInfer<I>) => Promise<ActionReport<Execution<NoInfer<O>>, NoInfer<E>>>;
}, boundary: ReplayBoundary<NoInfer<I>, NoInfer<O>, NoInfer<E>, RE>): {
  run: (input: I) => Promise<Result<Execution<O>, E | RE | ReplayInputError>>;
  runDetailed: {
    <A, B>(input: I, capture: WorkflowCapture<A, B>): Promise<ReplayReport<O, E, RE> & ObservationReport<A, B>>;
    (input: I): Promise<ReplayReport<O, E, RE>>;
  };
};
export function withReplay<I, O, E, RE>(command: {
  readonly run: (input: I) => Promise<Result<Execution<O>, E>>;
  readonly runDetailed?: (input: NoInfer<I>) => Promise<ActionReport<Execution<NoInfer<O>>, NoInfer<E>>>;
} & EffectExecutable<I, Execution<O>, E>, boundary: ReplayBoundary<NoInfer<I>, NoInfer<O>, NoInfer<E>, RE>) {
  const runCommand = command.run.bind(command);
  const detail = command.runDetailed;
  const detailedCommand = detail ? inheritDetailed(detail.bind(command), detail) : undefined;
  const lookup = boundary.lookup.bind(boundary), resolveAfter = boundary.resolveAfter.bind(boundary);
  const build = command.toEffect?.bind(command);
  const toReportEffect = (input: I, detailed: boolean, observe?: StageObserver): Effect.Effect<ReplayReport<O, E, RE>> => Effect.gen(function* () {
    const trace: ReplayTrace[] = [];
    const snapshot = observe?.('replay.snapshot', input);
    let request: I;
    try { request = snapshotData(input); }
    catch {
      const result = err({ kind: 'ReplayInputNotCloneable' as const }); snapshot?.(result);
      trace.push({ kind: 'snapshot', status: 'error' }); return { result, trace, attempt: null };
    }
    snapshot?.(ok(request)); trace.push({ kind: 'snapshot', status: 'ok' });
    return yield* receiptProgram({
      trace,
      lookup: phase => Effect.promise(async () => observe
        ? observeEffect(`replay.lookup:${phase}`, request, () => lookup(request), observe) : lookup(request)).pipe(Effect.flatMap(fromDomainResult)),
      command: () => {
        if (build) {
          const state: EvaluationState = { trace: [], plan: null };
          const finish = observe?.('replay.command', request);
          return domainResult(build(request, observe, state)).pipe(Effect.map(result => {
            const retained = retainResult(state, result); finish?.(retained);
            return { result: retained, trace: detailed ? state.trace : null, plan: detailed ? state.plan : null };
          }));
        }
        const perform = async () => detailed && detailedCommand ? invokeDetailed(detailedCommand, request, observe)
          : { result: await runCommand(request), trace: null, plan: null };
        return Effect.promise(async () => {
          const receive = observe?.('replay.command', request);
          try { const attempt = await perform(); receive?.(attempt.result); return attempt; }
          catch (cause) { receive?.defect?.(); throw cause; }
        });
      },
      resolveAfter: error => {
        const finish = observe?.scope?.('replay.resolve-after');
        try { const result = resolveAfter(error); finish?.('ok'); return result; }
        catch (cause) { finish?.('defect'); throw cause; }
      },
    });
  });
  const execute = (input: I, detailed: boolean, observe?: StageObserver) => runPromise(toReportEffect(input, detailed, observe));
  function detailed<A, B>(input: I, capture: WorkflowCapture<A, B>): Promise<ReplayReport<O, E, RE> & ObservationReport<A, B>>;
  function detailed(input: I): Promise<ReplayReport<O, E, RE>>;
  async function detailed<A, B>(input: I, capture?: WorkflowCapture<A, B>) {
    if (!capture) return execute(input, true);
    const recorder = createObservation(capture);
    return { ...await execute(input, true, recorder.observe), ...recorder.report() };
  }
  return registerStructure({
    run: async (input: I): Promise<Result<Execution<O>, E | RE | ReplayInputError>> => (await execute(input, false)).result,
    runDetailed: registerDetailed(detailed, (input: I, observe) => execute(input, true, observe)),
  }, structureSequence(structureStep('replay.snapshot'), structureStep('replay.lookup:before', 'effect'),
    structureBranch('replay.cached', emptyStructure, structureSequence(structureOf(command),
      structureBranch('replay.command-failed', structureBranch('replay.resolve-after', structureStep('replay.lookup:after-error', 'effect'), emptyStructure), emptyStructure)))));
}
