import * as Effect from 'effect/Effect';
import { observeProgram, rememberResult, evaluateAsync, type EffectExecutable, type EvaluationState } from './effect-runtime.js';
import { bindDetailed, invokeDetailed, registerDetailed } from './instrumentation.js';
import type { StageObserver } from './workflow.js';
import { registerStructure, structureOf, structureSequence, loadStructure } from './structure.js';
import type { Result } from './result.js';
import type { Trace } from './workflow.js';
export interface ActionReport<O, E> {
  readonly result: Result<O, E>;
  readonly trace: readonly Trace[];
  readonly plan: unknown;
}
/** A compiled action. Runtime capability is inherited without widening business types. */
export interface Action<I, O, E> {
  run: (input: I) => Promise<Result<O, E>>;
  runDetailed: (input: I) => Promise<ActionReport<O, E>>;
  /** @internal */
  readonly toEffect: NonNullable<EffectExecutable<I, O, E>['toEffect']>;
}
export type ActionLoad<I, C, E> = ((input: I) => Promise<Result<C, E>>) | {
  readonly runDetailed: (input: I) => Promise<ActionReport<C, E>>;
  /** @internal */
  readonly toEffect?: EffectExecutable<I, C, E>['toEffect'];
};
/** Capture adapter methods once; function receivers are bound only when supplied. */
export function captureLoad<I, C, E>(load: ActionLoad<I, C, E>, receiver?: object): ActionLoad<I, C, E> {
  if (typeof load === 'function') return receiver ? load.bind(receiver) : load;
  return registerStructure(Object.freeze({ runDetailed: bindDetailed(load), ...(load.toEffect ? { toEffect: load.toEffect.bind(load) } : {}) }), structureOf(load));
}
/** Bind each invocation to its own request; do not cache request-scoped commands. */
/** @internal */
export function requestAction<I, O, E>(create: (input: I) => Action<I, O, E>): Action<I, O, E> {
  return {
    toEffect: (input, observe, state) => create(input).toEffect(input, observe, state),
    run: input => create(input).run(input),
    runDetailed: registerDetailed((input: I) => create(input).runDetailed(input),
      (input: I, observe) => invokeDetailed(bindDetailed(create(input)), input, observe)),
  };
}
type Loader = ActionLoad<never, unknown, unknown>;
type LoadResult<L> = L extends (input: never) => infer R ? Awaited<R>
  : L extends { runDetailed: (input: never) => infer D } ? Awaited<D> extends { result: infer R } ? R : never : never;
type Value<R> = R extends { ok: true; value: infer C } ? C : never;
type Failure<R> = R extends { ok: false; error: infer E } ? E : never;
type Loaded<L> = Value<LoadResult<L>>;
type LoadError<L> = Failure<LoadResult<L>>;
// A dynamically selected loader must accept the request in every possible branch.
type LoadCall<L> = L extends (input: never) => unknown ? L : L extends { runDetailed: infer F } ? F : never;
type LoadInput<L> = [LoadCall<L>] extends [(input: infer I) => unknown] ? I : never;
/** Contextualize an inline async loader without making its return type depend on itself. */
export function defineAction<I, C, LE, O, ME>(config: {
  loadName: string;
  load: (input: I) => Promise<Result<C, LE>>;
  mutation: { readonly runDetailed: (input: NoInfer<C>) => Promise<ActionReport<O, ME>> };
}): Action<I, O, LE | ME>;
/** Infer the loader before checking that the mutation accepts every loaded value. */
export function defineAction<L extends object, O, ME>(config: {
  loadName: string;
  load: L & NoInfer<[L] extends [Loader] ? unknown : never>;
  mutation: { readonly runDetailed: (input: NoInfer<Loaded<L>>) => Promise<ActionReport<O, ME>> };
}): Action<LoadInput<L>, O, LoadError<L> | ME>;
/** Preserve explicit type arguments while checking the consumer contravariantly. */
export function defineAction<I, C, LE, O, ME>(config: {
  loadName: string;
  load: ActionLoad<I, C, LE>;
  mutation: { readonly runDetailed: (input: NoInfer<C>) => Promise<ActionReport<O, ME>> };
}): Action<I, O, LE | ME>;
/** Connect host-owned IO to a typed mutation; execute each phase exactly once. */
export function defineAction<I, C, LE, O, ME>(config: {
  loadName: string;
  load: ActionLoad<I, C, LE>;
  mutation: { runDetailed(input: C): Promise<ActionReport<O, ME>> } & EffectExecutable<C, O, ME>;
}) {
  const load = captureLoad(config.load, config), loadName = config.loadName;
  const mutation = config.mutation, runMutation = bindDetailed(mutation);
  const buildMutation = mutation.toEffect?.bind(mutation);
  const toEffect = (input: I, observe: StageObserver | undefined, state: EvaluationState): Effect.Effect<O, LE | ME> => {
    const loaded = typeof load !== 'function' && load.toEffect
      ? load.toEffect(input, observe?.live || observe?.nested ? observe : undefined, state)
      : Effect.promise(async () => {
        if (typeof load === 'function') return load(input);
        const report = await invokeDetailed(load.runDetailed, input, observe); state.trace.push(...report.trace); return report.result;
      }).pipe(Effect.flatMap(result => rememberResult(state, result)));
    return Effect.flatMap(observeProgram(loadName, input, loaded, observe, state) , value => buildMutation ? buildMutation(value, observe?.live || observe?.nested ? observe : undefined, state) : Effect.promise(() => invokeDetailed(runMutation, value, observe)).pipe(
      Effect.flatMap(report => { state.trace.push(...report.trace); state.plan = report.plan; return rememberResult(state, report.result); })));
  };
  async function execute(input: I, observe?: StageObserver): Promise<ActionReport<O, LE | ME>> {
    return evaluateAsync(toEffect, input, observe);
  }
  const runDetailed = registerDetailed((input: I) => execute(input), execute);
  async function run(input: I): Promise<Result<O, LE | ME>> { return (await runDetailed(input)).result; }
  return registerStructure({ run, runDetailed, toEffect }, structureSequence(loadStructure(load, loadName), structureOf(mutation)));
}
