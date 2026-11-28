import * as Fx from 'effect/Effect';
import { observeProgram, rememberResult, evaluateAsync, type EffectExecutable, type EvaluationState } from './effect-runtime.js';
import { bindDetailed, invokeDetailed, registerDetailed } from './instrumentation.js';
import { registerStructure, structureOf, structureSequence, structureStep, emptyStructure } from './structure.js';
import { ok, type Result } from './result.js';
import { type Workflow, type Evaluation, type Trace, type StageObserver, type WorkflowCapture } from './workflow.js';
import { createObservation, type ObservationReport } from './observation.js';
import { captureLoad, type Action, type ActionReport } from './action.js';
interface Report<O, E> { readonly result: Result<O, E>; readonly trace: readonly Trace[] }
type Effect<I, O, E> = ((value: I) => Promise<Result<O, E>>) | { readonly runDetailed: (value: I) => Promise<ActionReport<O, E>> };
type ContextKeys<T> = T extends unknown ? keyof T : never;
type FreshField<O, K extends string> = string extends K ? never
  : [O] extends [object] ? Extract<K, ContextKeys<O>> extends never ? K : never : never;
type WithField<O, K extends string, N> = K extends unknown ? O & Readonly<Record<K, N>> : never;
// Named attachment is deliberately limited to data records. The callback form
// remains available for opaque contexts, replacement and arbitrary projections.
function checkFieldContext(context: unknown, field: string): asserts context is Record<string, unknown> {
  if (typeof context !== 'object' || context === null ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(context))) throw new TypeError('EffectFieldRequiresDataRecord');
  for (const descriptor of Object.values(Object.getOwnPropertyDescriptors(context))) {
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) throw new TypeError('EffectFieldRequiresDataRecord');
  }
  // Symbol descriptors are not included by Object.values.
  for (const key of Object.getOwnPropertySymbols(context)) {
    const descriptor = Object.getOwnPropertyDescriptor(context, key)!;
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) throw new TypeError('EffectFieldRequiresDataRecord');
  }
  if (Object.hasOwn(context, field)) throw new TypeError('EffectFieldAlreadyExists');
}
/** Capture overload first: ordinary loader/command ReturnType remains ActionReport. */
function detailed<I, O, E>(perform: (input: I, observe?: StageObserver) => Promise<ActionReport<O, E>>) {
  function runDetailed<A, B>(input: I, capture: WorkflowCapture<A, B>): Promise<ActionReport<O, E> & ObservationReport<A, B>>;
  function runDetailed(input: I): Promise<ActionReport<O, E>>;
  async function runDetailed<A, B>(input: I, capture?: WorkflowCapture<A, B>) {
    if (!capture) return perform(input);
    const recorder = createObservation(capture);
    return { ...await perform(input, recorder.observe), ...recorder.report() };
  }
  return registerDetailed(runDetailed, perform);
}
export interface ProcessAction<I, O, E> extends Action<I, O, E> {
  runDetailed: {
    <A, B>(input: I, capture: WorkflowCapture<A, B>): Promise<ActionReport<O, E> & ObservationReport<A, B>>;
    (input: I): Promise<ActionReport<O, E>>;
  };
}
/** IO orchestration is intentionally separate from the synchronous, pure Workflow API. */
class Process<I, O, E> {
  /** @internal */
  readonly toEffect: (input: I, observe: StageObserver | undefined, state: EvaluationState) => Fx.Effect<O, E>;
  /** @internal */
  constructor(toEffect: (input: I, observe: StageObserver | undefined, state: EvaluationState) => Fx.Effect<O, E>) {
    this.toEffect = toEffect;
    const runDetailed = detailed(async (input: I, observe) => {
      const report = await evaluateAsync(toEffect, input, observe);
      return { ...report, plan: null }; // A non-commit Process does not expose a mutation plan.
    });
    this.runDetailed = runDetailed;
    this.run = async (input: I): Promise<Result<O, E>> => (await runDetailed(input)).result;
  }
  /** Execute once; optional selected-value capture is isolated from business failures. */
  readonly runDetailed: ReturnType<typeof detailed<I, O, E>>;
  readonly run: (input: I) => Promise<Result<O, E>>;
  through<N, F>(flow: Workflow<O, N, F> & { readonly run: (value: O) => Result<N, F> }): Process<I, N, E | F> {
    const build = flow.toEffect.bind(flow);
    return registerStructure(new Process<I, N, E | F>((input, observe, state) =>
      Fx.flatMap(this.toEffect(input, observe, state), value => build(value, observe, state))),
      structureSequence(structureOf(this), structureOf(flow)));
  }
  /** Explicitly construct the next input from the prior context and successful IO value. */
  effect<N, F, const K extends string>(name: string, perform: Effect<O, N, F>, field: K & FreshField<O, K>): Process<I, WithField<O, K, N>, E | F>;
  effect<N, F, P>(name: string, perform: Effect<O, N, F>, project: (context: O, value: NoInfer<N>) => P): Process<I, P, E | F>;
  /** Without a projector, the adapter returns the next workflow's complete input. */
  effect<N, F>(name: string, perform: Effect<O, N, F>): Process<I, N, E | F>;
  effect<N, F, P>(name: string, perform: Effect<O, N, F>, project?: string | ((context: O, value: NoInfer<N>) => P)): Process<I, N | P, E | F> {
    const effect = captureLoad(perform);
    return registerStructure(new Process<I, N | P, E | F>((input, observe, state) =>
      Fx.flatMap(this.toEffect(input, observe, state), context => Fx.suspend(() => {
        const program = Fx.suspend(() => {
          if (typeof project === 'string') checkFieldContext(context, project);
          const source = typeof effect !== 'function' && effect.toEffect ? effect.toEffect(context, observe?.live ? observe : undefined, state)
            : Fx.promise(async () => {
              if (typeof effect === 'function') return effect(context);
              const report = await invokeDetailed(effect.runDetailed, context, observe); state.trace.push(...report.trace); return report.result;
            }).pipe(Fx.flatMap(result => rememberResult(state, result)));
          return Fx.flatMap(source, (value): Fx.Effect<N | P, F> => {
            if (typeof project === 'string') { checkFieldContext(context, project); return rememberResult(state, ok({ ...context, [project]: value } as P)); }
            if (typeof project === 'function') return rememberResult(state, ok(project(context, value)));
            return Fx.succeed(value);
          });
        });
        return observeProgram(name, context, program, observe, state);
      }))), structureSequence(structureOf(this), ...(typeof effect === 'function' ? [] : [structureOf(effect)]), structureStep(name, 'effect')));
  }
  /** The bound mutation owns its pure final decision and single save. */
  commit<S, F>(mutation: { readonly runDetailed: (input: NoInfer<O>) => Promise<ActionReport<S, F>> }): ProcessAction<I, S, E | F>;
  commit<S, F>(mutation: { readonly runDetailed: (input: NoInfer<O>) => Promise<ActionReport<S, F>> } & EffectExecutable<O, S, F>): ProcessAction<I, S, E | F> {
    const build = this.toEffect.bind(this), commit = bindDetailed(mutation), compiledCommit = mutation.toEffect?.bind(mutation);
    const toEffect = (input: I, observe: StageObserver | undefined, state: EvaluationState): Fx.Effect<S, E | F> =>
      Fx.flatMap(build(input, observe, state), value => observeProgram('commit', value,
        compiledCommit ? compiledCommit(value, observe?.live ? observe : undefined, state) : Fx.promise(() => invokeDetailed(commit, value, observe)).pipe(
          Fx.flatMap(report => { state.trace.push(...report.trace); state.plan = report.plan; return rememberResult(state, report.result); })), observe, state, false));
    const runDetailed = detailed(async (input: I, observe): Promise<ActionReport<S, E | F>> => {
      return evaluateAsync(toEffect, input, observe);
    });
    async function run(input: I): Promise<Result<S, E | F>> { return (await runDetailed(input)).result; }
    return registerStructure({ run, runDetailed, toEffect }, structureSequence(structureOf(this), structureOf(mutation)));
  }
}
/** A process executes effects on run; it has no pretend-pure prepare/inspect API. */
export function process<I>() {
  return registerStructure(new Process<I, I, never>(input => Fx.succeed(input)), emptyStructure);
}

// Public type name for consumers exporting composed processes; no runtime constructor export.
export type { Process };
