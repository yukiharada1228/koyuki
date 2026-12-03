import * as Effect from 'effect/Effect';
import { observeProgram, rememberResult, retainResult, domainResult, runSync, evaluateAsync, type EvaluationState, type EffectExecutable } from './effect-runtime.js';
import { registerDetailed } from './instrumentation.js';
import { observeEffect, snapshotCapture } from './observation.js';
import { registerStructure, structureOf, structureStep, structureSequence, structureBranch } from './structure.js';
import type { Result } from './result.js';
export type Rule<I, O, E> = (input: I) => Result<O, E>;
// A function property keeps input contravariance in emitted declarations, where private
// implementation fields no longer carry the class's input variance.
type WorkflowConsumer<I, O, E> = Workflow<I, O, E> & { readonly run: Rule<I, O, E> };
export interface Trace { readonly step: string; readonly status: 'ok' | 'error' }
export interface Evaluation<O, E> { result: Result<O, E>; trace: readonly Trace[] }
export interface StepObservation<I, R> { readonly step: string; readonly input: I; readonly result: R }
export interface WorkflowCapture<I, R> {
  /** Opt in to selections inside nested Koyuki actions/processes. Opaque functions remain boundaries. */
  readonly includeNested?: true;
  readonly input: (value: unknown, step: string) => I;
  readonly result: (value: Result<unknown, unknown>, step: string) => R;
}
/** Internal stage hook. The returned receiver retains that stage's selected input. */
export type StageStatus = 'ok' | 'error' | 'defect' | 'aborted';
export type StageReceiver = ((result: Result<unknown, unknown>) => void) & { readonly defect?: () => void; readonly aborted?: () => void };
export type StageObserver = ((step: string, input: unknown) => StageReceiver) & {
  readonly live?: true;
  /** @internal */
  readonly nested?: true;
  readonly scope?: (name: string) => (status: StageStatus) => void;
};
export class Workflow<I, O, E> {
  readonly name: string;
  readonly steps: readonly string[];
  /** @internal Compiled execution graph, never part of the authoring contract. */
  readonly toEffect: (input: I, observe: StageObserver | undefined, state: EvaluationState) => Effect.Effect<O, E>;
  private constructor(name: string, steps: readonly string[], build: (input: I, observe: StageObserver | undefined, state: EvaluationState) => Effect.Effect<O, E>) {
    this.name = name; this.steps = steps; this.toEffect = build;
  }
  /** @internal Only declaration compilers construct execution graphs. */
  static compile<I, O, E>(name: string, steps: readonly string[], build: (input: I, observe: StageObserver | undefined, state: EvaluationState) => Effect.Effect<O, E>): Workflow<I, O, E> {
    return new Workflow(name, steps, build);
  }
  private evaluate(input: I, observe?: StageObserver): Evaluation<O, E> {
    const trace: Trace[] = [];
    const state: EvaluationState = { trace };
    const result = retainResult(state, runSync(domainResult(Effect.suspend(() => this.toEffect(input, observe, state)))));
    return { result, trace };
  }
  readonly run = (input: I): Result<O, E> => this.evaluate(input).result;
  inspect(input: I): Evaluation<O, E>;
  inspect<A, B>(input: I, capture: WorkflowCapture<A, B>): Evaluation<O, E> & { readonly observations: readonly StepObservation<A, B>[] };
  inspect<A, B>(input: I, capture?: WorkflowCapture<A, B>): Evaluation<O, E> & { readonly observations?: readonly StepObservation<A, B>[] } {
    if (!capture) return this.evaluate(input);
    const observations: StepObservation<A, B>[] = [];
    const evaluation = this.evaluate(input, (step, value) => {
      // Select before cloning: unselected fields never enter the recorded snapshot.
      const before = snapshotCapture(capture.input(value, step));
      return result => observations.push(Object.freeze({ step, input: before, result: snapshotCapture(capture.result(result, step)) }));
    });
    return { ...evaluation, observations: Object.freeze(observations) };
  }
  branch<N extends O, A, B, F, G>(name: string, predicate: (value: O) => value is N,
    paths: { yes: WorkflowConsumer<N, A, F>; no: WorkflowConsumer<Exclude<O, N>, B, G> }): Workflow<I, A | B, E | F | G>;
  branch<A, B, F, G>(name: string, predicate: (value: O) => boolean,
    paths: { yes: WorkflowConsumer<O, A, F>; no: WorkflowConsumer<O, B, G> }): Workflow<I, A | B, E | F | G>;
  branch<A, B, F, G>(name: string, predicate: (value: O) => boolean,
    paths: { yes: Workflow<never, A, F>; no: Workflow<never, B, G> }): Workflow<I, A | B, E | F | G> {
    const branches = Object.freeze({ yes: paths.yes, no: paths.no });
    return registerStructure(Workflow.compile<I, A | B, E | F | G>(this.name, [...this.steps, name], (input, observe, state) =>
      Effect.flatMap(this.toEffect(input, observe, state), value => Effect.suspend(() => {
        const finish = observe?.live ? observe.scope?.(name) : undefined;
        return Effect.suspend<A | B, F | G, never>(() => {
          const selected = predicate(value) ? 'yes' : 'no';
          state.trace.push({ step: `${name}:${selected}`, status: 'ok' });
          if (observe?.live) observe.scope?.(`${name}:${selected}`)?.('ok');
          // Overloads establish the predicate/path input relationship.
          return branches[selected].toEffect(value as never, observe, state);
        }).pipe(Effect.onExit(exit => Effect.sync(() => {
          finish?.(exit._tag === 'Success' ? 'ok' : exit.cause.reasons.some(reason => reason._tag === 'Die') ? 'defect' : 'error');
        })));
      }))), structureSequence(structureOf(this), structureBranch(name, structureOf(branches.yes), structureOf(branches.no))));
  }
  then<N, F>(name: string, rule: Rule<O, N, F>): Workflow<I, N, E | F> {
    return registerStructure(Workflow.compile<I, N, E | F>(this.name, [...this.steps, name], (input, observe, state) =>
      Effect.flatMap(this.toEffect(input, observe, state), value => observeProgram(name, value,
        Effect.sync(() => rule(value)).pipe(Effect.flatMap(result => rememberResult(state, result))), observe, state))), structureSequence(structureOf(this), structureStep(name)));
  }
}
type WorkflowSuccess<R> = R extends { ok: true; value: infer O } ? O : never;
type WorkflowFailure<R> = R extends { ok: false; error: infer E } ? E : never;
type WorkflowRule<F> = Extract<F, Rule<never, unknown, unknown>>;
type WorkflowInput<F extends object> = Parameters<WorkflowRule<F>>[0];
type CheckedWorkflowRule<F extends object> = [F] extends [Rule<WorkflowInput<F>, WorkflowSuccess<ReturnType<WorkflowRule<F>>>, WorkflowFailure<ReturnType<WorkflowRule<F>>>>] ? unknown : never;
// Keep contextual inference first. The fallback infers the actual callable
// without a contextual call signature, then checks every candidate's contract.
export function workflow<I, O, E>(name: string, rule: Rule<I, O, E>): Workflow<I, O, E>;
export function workflow<F extends object>(name: string, rule: F & NoInfer<CheckedWorkflowRule<F>>): Workflow<WorkflowInput<F>, WorkflowSuccess<ReturnType<WorkflowRule<F>>>, WorkflowFailure<ReturnType<WorkflowRule<F>>>>;
// Keep the original signature last for Parameters/ReturnType reflection too.
export function workflow<I, O, E>(name: string, rule: Rule<I, O, E>): Workflow<I, O, E>;
export function workflow<I, O, E>(name: string, rule: Rule<I, O, E>): Workflow<I, O, E> {
  return registerStructure(Workflow.compile(name, [name], (input, observe, state) => observeProgram(name, input,
    Effect.sync(() => rule(input)).pipe(Effect.flatMap(result => rememberResult(state, result))), observe, state)), structureStep(name));
}
// A diagnostic snapshot is not the execution capability or the replay identity.
// Inspect data descriptors first so reporting never invokes domain accessors.
function describeDecision(operation: string, input: unknown): unknown {
  try {
    const active = new Set<object>(), inspected = new Set<object>();
    function inspect(value: unknown): void {
      if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value)) return;
      if (typeof value !== 'object' || value === null) throw new Error('OpaquePlanInput');
      if (active.has(value)) throw new Error('OpaquePlanInput');
      if (inspected.has(value)) return;
      const array = Array.isArray(value), prototype = Object.getPrototypeOf(value);
      if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) throw new Error('OpaquePlanInput');
      const descriptors = Object.getOwnPropertyDescriptors(value);
      const length: unknown = array ? descriptors.length?.value : undefined;
      if (array && (typeof length !== 'number' || !Number.isSafeInteger(length) || length < 0)) throw new Error('OpaquePlanInput');
      active.add(value);
      for (const key of Reflect.ownKeys(descriptors)) {
        if (typeof key !== 'string') throw new Error('OpaquePlanInput');
        if (array && key === 'length') continue;
        const descriptor = descriptors[key]!;
        if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) throw new Error('OpaquePlanInput');
        if (array && (!/^(0|[1-9][0-9]*)$/.test(key) || typeof length !== 'number' || Number(key) >= length)) throw new Error('OpaquePlanInput');
        inspect(descriptor.value);
      }
      if (array && typeof length === 'number' && Object.keys(descriptors).length !== length + 1) throw new Error('OpaquePlanInput');
      active.delete(value); inspected.add(value);
    }
    inspect(input);
    return { kind: 'write', operation, input: structuredClone(input) };
  } catch {
    return { kind: 'write', operation, inputStatus: 'unavailable' };
  }
}
export interface Mutation<I, O, E, S, F> {
  readonly run: (input: I) => Promise<Result<S, E | F>>;
  runDetailed: (input: I) => Promise<{ result: Result<S, E | F>; trace: readonly Trace[]; plan: unknown }>;
  readonly prepare: (input: I) => Evaluation<O, E>;
  readonly steps: readonly string[];
  /** @internal */
  readonly toEffect: NonNullable<EffectExecutable<I, S, E | F>['toEffect']>;
}
export function bindMutation<I, O, E, S, F>(config: {
  workflow: WorkflowConsumer<I, O, E>;
  operation: string;
  save: (value: NoInfer<O>) => Promise<Result<S, F>>;
}): Mutation<I, O, E, S, F> {
  const flow = config.workflow, operation = config.operation;
  const save = config.save.bind(config);
  const inspect: (input: I) => Evaluation<O, E> = flow.inspect.bind(flow);
  const toEffect = (input: I, observe: StageObserver | undefined, state: EvaluationState): Effect.Effect<S, E | F> =>
    Effect.flatMap(flow.toEffect(input, observe, state), value => Effect.suspend(() => {
      state.plan = describeDecision(operation, value);
      return Effect.promise(() => observe ? observeEffect(operation, value, () => save(value), observe) : save(value)).pipe(
        Effect.flatMap(result => { state.trace.push({ step: operation, status: result.ok ? 'ok' : 'error' }); return rememberResult(state, result); }));
    }));
  async function execute(input: I, observe?: StageObserver) { return evaluateAsync(toEffect, input, observe); }
  const runDetailed = registerDetailed((input: I) => execute(input), execute);
  async function run(input: I): Promise<Result<S, E | F>> { return (await runDetailed(input)).result; }
  return registerStructure({ run, runDetailed, toEffect, prepare: (input: I) => inspect(input), steps: flow.steps },
    structureSequence(structureOf(flow), structureStep(operation, 'save')));
}
