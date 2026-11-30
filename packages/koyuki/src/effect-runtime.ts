import * as Effect from 'effect/Effect';
import * as Exit from 'effect/Exit';
import * as Cause from 'effect/Cause';
import { ok, err, type Result } from './result.js';
/** Data-only domain boundary. Business failures use Effect's error channel internally. */
/** @internal */
export const fromDomainResult = <A, E>(result: Result<A, E>): Effect.Effect<A, E> => result.ok ? Effect.succeed(result.value) : Effect.fail(result.error);
/** @internal */
export const domainResult = <A, E, R>(program: Effect.Effect<A, E, R>): Effect.Effect<Result<A, E>, never, R> =>
  Effect.match(program, { onSuccess: value => ok(value), onFailure: error => err(error) });
/** Defects remain rejected/thrown original values, never disguised as domain errors. */
/** @internal */
export function runSync<A>(program: Effect.Effect<A>): A {
  const exit = Effect.runSyncExit(program);
  if (Exit.isFailure(exit)) throw Cause.squash(exit.cause);
  return exit.value;
}
/** @internal */
export async function runPromise<A>(program: Effect.Effect<A>): Promise<A> {
  const exit = await Effect.runPromiseExit(program);
  if (Exit.isFailure(exit)) throw Cause.squash(exit.cause);
  return exit.value;
}

/** @internal */
export interface EvaluationState {
  readonly trace: import('./workflow.js').Trace[];
  plan?: unknown;
  lastResult?: Result<unknown, unknown>;
}
/** @internal */
export function rememberResult<A, E>(state: EvaluationState, result: Result<A, E>): Effect.Effect<A, E> {
  state.lastResult = result; return fromDomainResult(result);
}
function sameResult<A, E>(candidate: Result<unknown, unknown>, result: Result<A, E>): candidate is Result<A, E> {
  return candidate.ok ? result.ok && Object.is(candidate.value, result.value) : !result.ok && Object.is(candidate.error, result.error);
}
/** @internal */
export function retainResult<A, E>(state: EvaluationState, result: Result<A, E>): Result<A, E> {
  return state.lastResult && sameResult(state.lastResult, result) ? state.lastResult : result;
}

/** One DTO conversion at an asynchronous public execution boundary. */
/** @internal */
export async function evaluateAsync<I, O, E>(
  build: (input: I, observe: import('./workflow.js').StageObserver | undefined, state: EvaluationState) => Effect.Effect<O, E>,
  input: I, observe?: import('./workflow.js').StageObserver,
): Promise<import('./action.js').ActionReport<O, E>> {
  const state: EvaluationState = { trace: [], plan: null };
  const result = retainResult(state, await runPromise(domainResult(Effect.suspend(() => build(input, observe, state)))));
  return { result, trace: state.trace, plan: state.plan };
}

/** @internal */
export interface EffectExecutable<I, O, E> {
  readonly toEffect?: (input: I, observe: import('./workflow.js').StageObserver | undefined, state: EvaluationState) => Effect.Effect<O, E>;
}
/** One Effect stage; Koyuki contributes only the business name and capture projection. */
/** @internal */
export function observeProgram<A, E>(name: string, input: unknown, program: Effect.Effect<A, E>, observe: import('./workflow.js').StageObserver | undefined, state: EvaluationState, record = true): Effect.Effect<A, E> {
  return Effect.suspend(() => {
    const receive = observe?.(name, input);
    return program.pipe(Effect.onExit(exit => Effect.sync(() => {
      if (Exit.isSuccess(exit)) { receive?.(ok(exit.value)); if (record) state.trace.push({ step: name, status: 'ok' }); }
      else if (Cause.hasInterruptsOnly(exit.cause)) receive?.aborted?.();
      else if (Cause.hasDies(exit.cause)) receive?.defect?.();
      else {
        const reason = exit.cause.reasons.find(reason => reason._tag === 'Fail');
        if (reason?._tag === 'Fail') receive?.(err(reason.error));
        if (record) state.trace.push({ step: name, status: 'error' });
      }
    })), Effect.withSpan(name));
  });
}
