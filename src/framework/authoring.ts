import { notificationChannel } from './notification-channel.js';
import * as Effect from 'effect/Effect';
import * as Exit from 'effect/Exit';
import * as Cause from 'effect/Cause';
import * as Queue from 'effect/Queue';
import { runPromise, observeProgram, fromDomainResult, type EvaluationState } from './effect-runtime.js';
export type { ExecutionScopeOptions } from './operation-runtime.js';
import type { ExecutionScopeOptions } from './operation-runtime.js';
import * as EffectContext from 'effect/Context';
import * as Option from 'effect/Option';
import type { Definition, RuntimeDefinition } from './engine-definition.js';
import { compileOperation } from './compile-operation.js';
import { ExecutionAborted, type OperationExecutionOptions } from './execution-control.js';
export { ExecutionAborted } from './execution-control.js';
export type { OperationExecutionOptions } from './execution-control.js';
/** Mount is synchronous; IO belongs to execute. Import concrete modules to keep the public barrel acyclic. */
import { defineCommand } from './command.js';
import { defineAction } from './action.js';
import { process } from './process.js';
import { workflow } from './workflow.js';
import { withReplay, type Execution, type ReplayBoundary, type ReplayInputError, type ReplayReport } from './replay.js';
import type { Result } from './result.js';
import { createObservation, type ObservationReport } from './observation.js';
import { Workflow, type Rule, type WorkflowCapture, type StageObserver, type StageReceiver } from './workflow.js';
import { bindDetailed, bindDetailedFunction, invokeDetailed, registerDetailed } from './instrumentation.js';
import { executionSession, type ExecutionOptions, type OperationReport } from './execution.js';
import type { ActionLoad, ActionReport } from './action.js';
import { loadResources, trackPublications, collectPublications, type ResourceSpec, type NeedsInput, type NeedsValues, type NeedsError, type Emission, type BusinessEvent, type EventEnvelope, type EventReport, type EventDelivery } from './wiring.js';
import { snapshotData } from './snapshot.js';
import { startView, type ViewDefinition, type ProjectionTable, type RefreshTable } from './authoring-view.js';
export { projection, defineView, refreshQuery } from './authoring-view.js';
export type { ViewDefinition, ProjectionTable, RefreshTable, BoundProjections, CheckedProjections, CheckedQueries, QueryStatus, ViewState, EventTrigger, ViewExecutor } from './authoring-view.js';
export type { Operation as ApplicationOperation } from './application.js';
export { defineResource, defineEvent, emit } from './wiring.js';
export type { BusinessResource, BusinessEvent, EventEnvelope, EventReport, EventDelivery, ResourceSpec, ResourceTable, NeedsInput, NeedsValues, NeedsError } from './wiring.js';
const emittedEvents = new WeakMap<object, readonly BusinessEvent<never>[]>();
type Handler<I, O, E> = (input: I) => Promise<Result<O, E>>;
type OperationHandler<I, O, E, D extends OperationReport<O, E>> = {
  readonly run: Handler<I, O, E>;
  readonly runDetailed: (input: I) => Promise<D>;
};
export interface BusinessOperation<I, O, E, D extends OperationReport<O, E> = ActionReport<O, E>> {
  readonly name: string;
  /** Builds a fresh handler synchronously in the current Provider scope; no caching or state. */
  readonly use: () => OperationHandler<I, O, E, D>;
}
// Infer from the declaration as a whole, rather than selecting one member's
// error type when a runtime-selected operation is a union. Input inference is
// deliberately non-distributive: every possible handler must accept the value.
type ExecutableOperation = BusinessOperation<never, unknown, unknown, OperationReport<unknown, unknown>>;
type OperationInput<T> = [T] extends [{ use: () => { run: (input: infer I) => Promise<unknown> } }] ? I : never;
type OperationDetail<T> = T extends { use: () => { runDetailed: (...args: never[]) => Promise<infer D> } } ? D : never;
type OperationResult<T> = T extends { use: () => { run: (...args: never[]) => Promise<infer R> } } ? R : never;
type CapturedDetail<D, A, B> = D extends unknown ? Omit<D, 'observations' | 'observationErrors'> & ObservationReport<A, B> : never;
type Node = Readonly<{ evaluate: () => void }>;
type Children = Node | readonly Children[] | null;
interface Frame { values: EffectContext.Context<never>; handlers: Map<object, unknown>; names: Set<string>; events: Map<string, BusinessEvent<never>>; routes: Map<object, object[]>; collect?: BusinessEvent<never>[]; guards?: readonly ExecutionGuard[]; scope?: ExecutionScopeOptions }
let current: Frame | undefined;
function frame(): Frame {
  if (!current) throw new Error('HooksRequireComponentEvaluation');
  return current;
}
function within<R>(scope: Frame, evaluate: () => R): R {
  const previous = current;
  current = scope;
  try { return evaluate(); } finally { current = previous; }
}
function visit(children: Children): void {
  if (children === null) return;
  if (Array.isArray(children)) { for (const child of children) visit(child); return; }
  (children as Node).evaluate();
}
export function h<P>(component: (props: P) => Node, props: P, ...children: Children[]): Node {
  // Defer component evaluation until the enclosing Providers have established scope.
  return { evaluate: () => visit(component({ ...props, ...(children.length ? { children } : {}) })) };
}
export namespace h { export namespace JSX {
  export type Element = Node;
  export interface ElementChildrenAttribute { children: unknown }
  export interface IntrinsicAttributes { readonly key?: string | number }
} }
/** Group sibling operations without introducing another dependency scope. */
export function Fragment({ children }: { children: Children }): Node {
  return { evaluate: () => visit(children) };
}
let contextSequence = 0;
export interface BusinessContext<T> {
  readonly id: symbol;
  /** @internal Effect's dependency key is an implementation detail. */
  readonly service: EffectContext.Service<T, T>;
  readonly Provider: (props: { value: T; children: Children }) => Node;
  readonly type: T | undefined;
}
export function createContext<T>(): BusinessContext<T> {
  const service = EffectContext.Service<T>(`koyuki.context.${++contextSequence}`);
  const id = Symbol('Context');
  return {
    id, service,
    Provider({ value, children }: { value: T; children: Children }): Node {
      return { evaluate() {
        const parent = frame();
        const values = EffectContext.add(parent.values, service, value);
        within({ ...parent, values }, () => visit(children));
      } };
    },
    // Type-only witness; contexts cannot provide a default actor implicitly.
    type: undefined as T | undefined,
  };
}
export function useContext<T>(context: ReturnType<typeof createContext<T>>): T {
  const values = frame().values;
  const value = EffectContext.getOption(values, context.service);
  if (Option.isNone(value)) throw new Error('MissingContextProvider');
  return value.value;
}
/** Bind an explicit Resource graph in the current Provider scope.
 * No IO occurs until the resulting operation is invoked. */
export function useResources<N extends ResourceSpec>(needs: N): {
  readonly runDetailed: (input: NeedsInput<N>) => Promise<ActionReport<NeedsValues<N>, NeedsError<N>>>;
} {
  frame();
  return loadResources(needs);
}
/** Execution gates are separate from the domain Result and run before replay lookup or IO. */
type ExecutionGuard = (operation: Readonly<{ name: string }>) => Result<void, unknown> | Promise<Result<void, unknown>>;
export class ExecutionDenied extends Error {
  constructor(readonly operation: string, readonly reason: unknown) {
    super(`ExecutionDenied:${operation}`); this.name = 'ExecutionDenied';
  }
}
/** Captures dependencies now; evaluates the gate on every handler invocation. */
export function Guard({ useCheck, children }: { useCheck: () => ExecutionGuard; children: Children }): Node {
  return { evaluate() {
    const parent = frame(), check = useCheck();
    within({ ...parent, guards: [...(parent.guards ?? []), check] }, () => visit(children));
  } };
}
function guarded<H extends object>(name: string, handler: H): H {
  const guards = frame().guards ?? [];
  if (!guards.length) return handler;
  const bound = handler as unknown as OperationHandler<unknown, unknown, unknown, OperationReport<unknown, unknown>>;
  const detail = bindDetailedFunction(bound, bound.runDetailed);
  const perform = async (input: unknown, observe?: StageObserver, control?: OperationExecutionOptions) => {
    const state: EvaluationState = { trace: [] };
    const gate = Effect.forEach(guards, check => observeProgram(`${name}:guard`, undefined,
      Effect.promise(async () => check(Object.freeze({ name }))).pipe(Effect.flatMap(fromDomainResult)), observe, state, false).pipe(
        Effect.catch(error => Effect.die(new ExecutionDenied(name, error)))), { discard: true });
    const exit = await Effect.runPromiseExit(gate, { signal: control?.signal });
    if (Exit.isFailure(exit)) {
      if (Cause.hasInterruptsOnly(exit.cause)) throw new ExecutionAborted(name, false, control?.signal?.reason);
      throw Cause.squash(exit.cause);
    }
    // The save boundary owns its own interruption mask and receipt semantics.
    // Do not interrupt an opaque Promise around that boundary and lose commit evidence.
    return invokeDetailed(detail, input, observe, control);
  };
  const protectedHandler = {
    run: async (input: unknown) => (await perform(input)).result,
    runDetailed: registerDetailed((input: unknown) => perform(input), perform),
  };
  emittedEvents.set(protectedHandler, emittedEvents.get(handler) ?? []);
  return protectedHandler as unknown as H;
}
/** A reusable tree template; each scope mounts fresh handlers with isolated Providers. */
export function createApplicationTemplate(root: Node, options?: AuthoringOptions) {
  return Object.freeze({ scope: (provide: (children: Node) => Node) => createApplication(provide(root), options) });
}
function useDefinition(definition: RuntimeDefinition): unknown {
  const handler = compileOperation(definition, frame().scope);
  emittedEvents.set(handler, definition.emits?.map(item => item.event) ?? []);
  return handler;
}
type Decision<C> = Rule<C, unknown, unknown> | { readonly run: Rule<C, unknown, unknown> } | { readonly runDetailed: (input: C) => Promise<ActionReport<unknown, unknown>> };
type DecisionResult<X> = X extends (...args: never[]) => infer R ? Awaited<R> : X extends { run: (...args: never[]) => infer R } ? Awaited<R> : X extends { runDetailed: (...args: never[]) => infer R } ? Awaited<R> extends { result: infer V } ? V : never : never;
type DecisionSuccess<R> = R extends { ok: true; value: infer O } ? O : never;
type DecisionFailure<R> = R extends { ok: false; error: infer E } ? E : never;
type DecisionOutput<X> = DecisionSuccess<DecisionResult<X>>;
type DecisionError<X> = DecisionFailure<DecisionResult<X>>;
/** Stable business identity supplied to a custom operation Hook. */
export interface OperationIdentity { readonly name: string }
type ConnectedDefinition<N extends ResourceSpec, X, S, SE> = {
  readonly needs: N;
  readonly execute: X & NoInfer<Decision<NeedsValues<N>>>;
  readonly emits?: readonly Emission<DecisionOutput<NoInfer<X>>>[];
  readonly useSave: () => (value: DecisionOutput<NoInfer<X>>, input: NeedsInput<NoInfer<N>>, events: readonly EventEnvelope[]) => Promise<Result<S, SE>>;
};
// Specialize only if the supplied save actually promises the decision's narrower
// result. A broad monomorphic adapter may return another valid state and must stay broad.
type SavedCandidate<O, S> = [O] extends [S] ? O
  : S extends { readonly kind: 'committed' | 'replayed'; readonly value: infer V }
    ? [O] extends [V] ? { [K in keyof S]: K extends 'value' ? O : S[K] } : never : never;
type SavedOutput<D, O, S, E, I, C = SavedCandidate<O, S>> = [C] extends [never] ? S
  : D extends { useSave: () => (value: O, input: I, events: readonly EventEnvelope[]) => Promise<Result<C, E>> } ? C : S;
/** Capture a generic save before checking its boundary, without forcing its union
 * return through contextual S inference. Ordinary inline saves use the contextual overload below. */
export function defineOperation<N extends ResourceSpec, X, const F extends object>(name: string, definition: {
  readonly needs: N;
  readonly execute: X & NoInfer<Decision<NeedsValues<N>>>;
  readonly emits?: readonly Emission<DecisionOutput<NoInfer<X>>>[];
  readonly useSave: () => F & NoInfer<F extends (value: DecisionOutput<X>, input: NeedsInput<N>, events: readonly EventEnvelope[]) => Promise<Result<unknown, unknown>> ? unknown : never>;
  readonly useReplay?: never;
}): BusinessOperation<NeedsInput<N>, SavedOutput<{ useSave: () => F }, DecisionOutput<X>, DecisionOutput<F>, DecisionError<F>, NeedsInput<N>>, NeedsError<N> | DecisionError<X> | DecisionError<F>, ActionReport<SavedOutput<{ useSave: () => F }, DecisionOutput<X>, DecisionOutput<F>, DecisionError<F>, NeedsInput<N>>, NeedsError<N> | DecisionError<X> | DecisionError<F>> & EventReport>;
/** A data declaration: resource dependencies and event relations are compiled at mount. */
export function defineOperation<N extends ResourceSpec, X, S, SE, RE>(name: string, definition:
  ConnectedDefinition<N, X, Execution<S>, SE> & { readonly useReplay: () => ReplayBoundary<NeedsInput<N>, NoInfer<S>, NeedsError<N> | DecisionError<X> | SE, RE> }
): BusinessOperation<NeedsInput<N>, Execution<S>, NeedsError<N> | DecisionError<X> | SE | RE | ReplayInputError, ReplayReport<S, NeedsError<N> | DecisionError<X> | SE, RE> & EventReport>;
export function defineOperation<N extends ResourceSpec, X, S, SE>(name: string, definition:
  ConnectedDefinition<N, X, S, SE> & { readonly useReplay?: never }
): BusinessOperation<NeedsInput<N>, S, NeedsError<N> | DecisionError<X> | SE, ActionReport<S, NeedsError<N> | DecisionError<X> | SE> & EventReport>;
/** An operation Hook may declare typed emissions alongside its save boundary. */
export function defineOperation<I, C, LE, O, DE, S, SE, RE>(name: string, useDefinition: (operation: OperationIdentity) =>
  Omit<Definition<I, C, LE, O, DE, Execution<S>, SE>, 'name'> & { name?: never; needs?: never; emits: readonly Emission<NoInfer<O>>[]; replay: ReplayBoundary<NoInfer<I>, NoInfer<S>, LE | DE | SE, RE> }
): BusinessOperation<I, Execution<S>, LE | DE | SE | RE | ReplayInputError, ReplayReport<S, LE | DE | SE, RE> & EventReport>;
export function defineOperation<I, C, LE, O, DE, S, SE>(name: string, useDefinition: (operation: OperationIdentity) =>
  Omit<Definition<I, C, LE, O, DE, S, SE>, 'name'> & { name?: never; needs?: never; emits: readonly Emission<NoInfer<O>>[]; replay?: never }
): BusinessOperation<I, S, LE | DE | SE, ActionReport<S, LE | DE | SE> & EventReport>;
/** Declare an operation once; reuse it for JSX registration and execution. */
export function defineOperation<I, C, LE, O, DE, S, SE, RE>(name: string, useDefinition: (operation: OperationIdentity) =>
  Omit<Definition<I, C, LE, O, DE, Execution<S>, SE>, 'name'> & { name?: never; needs?: never; emits?: never; replay: ReplayBoundary<NoInfer<I>, NoInfer<S>, LE | DE | SE, RE> }
): BusinessOperation<I, Execution<S>, LE | DE | SE | RE | ReplayInputError, ReplayReport<S, LE | DE | SE, RE>>;
export function defineOperation<I, C, LE, O, DE, S, SE>(name: string, useDefinition: (operation: OperationIdentity) =>
  Omit<Definition<I, C, LE, O, DE, S, SE>, 'name'> & { name?: never; needs?: never; emits?: never; replay?: never }
): BusinessOperation<I, S, LE | DE | SE, ActionReport<S, LE | DE | SE>>;
export function defineOperation(name: string, factory: ((operation: OperationIdentity) => object) | { needs: ResourceSpec; execute: unknown; useSave: () => Function; emits?: readonly Emission<never>[]; useReplay?: () => object }) {
  if (!name.trim()) throw new Error('EmptyOperationName');
  return Object.freeze({ name, use() {
    const scope = frame(), collect: BusinessEvent<never>[] = [];
    const handler = within({ ...scope, collect }, () => {
      const setup = typeof factory === 'function' ? factory(Object.freeze({ name })) : {
        load: loadResources(factory.needs), execute: factory.execute, save: factory.useSave(), emits: factory.emits ?? [],
        ...(factory.useReplay ? { replay: factory.useReplay() } : {}),
      };
      return useDefinition({ ...setup, name } as RuntimeDefinition) as object;
    });
    const events = [...new Set([...(emittedEvents.get(handler) ?? []), ...collect])];
    emittedEvents.set(handler, events); scope.collect?.push(...events);
    return guarded(name, handler);
  } });
}

/** A read-only declaration: no persistence stage is available. */
export interface BusinessQuery<I, O, E> extends BusinessOperation<I, O, E> { readonly query: true }
export function defineQuery<N extends ResourceSpec, X>(name: string, definition: {
  needs: N; select: X & NoInfer<Rule<NeedsValues<N>, unknown, unknown> | Workflow<NeedsValues<N>, unknown, unknown>>;
}): BusinessQuery<NeedsInput<N>, DecisionOutput<X>, NeedsError<N> | DecisionError<X>> {
  if (!name.trim()) throw new Error('EmptyQueryName');
  return Object.freeze({ name, query: true as const, use() {
    frame();
    const select = definition.select as Rule<NeedsValues<N>, unknown, unknown> | Workflow<NeedsValues<N>, unknown, unknown>;
    const mutation = select instanceof Workflow ? select : workflow(`${name}:select`, select);
    const action = defineAction({ loadName: `${name}:load`, load: loadResources(definition.needs), mutation: process<NeedsValues<N>>().through(mutation) });
    const perform = (input: NeedsInput<N>, observe?: StageObserver) => invokeDetailed(bindDetailed(action), snapshotData(input), observe);
    return guarded(name, {
      run: async (input: NeedsInput<N>) => (await perform(input)).result,
      runDetailed: registerDetailed((input: NeedsInput<N>) => perform(input), perform),
    } as OperationHandler<NeedsInput<N>, DecisionOutput<X>, NeedsError<N> | DecisionError<X>, ActionReport<DecisionOutput<X>, NeedsError<N> | DecisionError<X>>>);
  } });
}
export function Query<I, O, E>({ query }: { query: BusinessQuery<I, O, E> }): Node { return Operation({ operation: query }); }

export function Operation<I, O, E, D extends OperationReport<O, E>>({ operation }: {
  operation: BusinessOperation<I, O, E, D>;
}): Node {
  return { evaluate() {
    const { handlers, names } = frame();
    if (handlers.has(operation) || names.has(operation.name)) throw new Error(`DuplicateOperation:${operation.name}`);
    const handler = operation.use();
    const captured = { run: handler.run.bind(handler), runDetailed: bindDetailedFunction(handler, handler.runDetailed) };
    handlers.set(operation, captured);
    names.add(operation.name);
    const events = emittedEvents.get(handler) ?? [];
    emittedEvents.set(captured, events);
    for (const event of events) registerEvent(event);
  } };
}
function registerEvent(event: BusinessEvent<never>) {
  const events = frame().events;
  if (events.has(event.name) && events.get(event.name) !== event) throw new Error(`DuplicateEvent:${event.name}`);
  events.set(event.name, event);
}
/** Register the consumer in its own Provider scope and connect this event once. */
export function On<T, O, E, D extends OperationReport<O, E>>({ event, operation }: {
  event: BusinessEvent<T>; operation: BusinessOperation<NoInfer<T>, O, E, D>;
}): Node {
  return { evaluate() {
    registerEvent(event as unknown as BusinessEvent<never>);
    Operation({ operation }).evaluate();
    const routes = frame().routes, receivers = routes.get(event) ?? [];
    routes.set(event, [...receivers, operation]);
  } };
}
function validateRoutes(handlers: Map<object, unknown>, events: Map<string, BusinessEvent<never>>, routes: Map<object, object[]>) {
  for (const handler of handlers.values()) for (const event of emittedEvents.get(handler as object) ?? []) {
    if (!event.external && !routes.get(event)?.length) throw new Error(`UnhandledEvent:${event.name}`);
  }
  const visited = new Set<object>(), active = new Set<object>();
  const visit = (event: BusinessEvent<never>) => {
    if (active.has(event)) throw new Error(`EventCycle:${event.name}`);
    if (visited.has(event)) return;
    active.add(event);
    for (const operation of routes.get(event) ?? []) for (const next of emittedEvents.get(handlers.get(operation) as object) ?? []) visit(next);
    active.delete(event); visited.add(event);
  };
  for (const event of events.values()) visit(event);
}
export interface AuthoringOptions extends ExecutionOptions { readonly maxDeliveries?: number; readonly scope?: ExecutionScopeOptions }
export function createApplication(root: Node, options?: AuthoringOptions) {
  const handlers = new Map<object, unknown>();
  const maxDeliveries = options?.maxDeliveries ?? 1000;
  if (!Number.isSafeInteger(maxDeliveries) || maxDeliveries <= 0) throw new Error('InvalidDeliveryLimit');
  const events = new Map<string, BusinessEvent<never>>(), routes = new Map<object, object[]>();
  within({ values: EffectContext.empty(), handlers, names: new Set(), events, routes, scope: options?.scope }, () => visit(root));
  validateRoutes(handlers, events, routes);
  const executions = executionSession(options);
  function entry<I, O, E, D extends OperationReport<O, E>>(operation: BusinessOperation<I, O, E, D>) {
    const handler = handlers.get(operation) as {
      run: Handler<I, O, E>;
      runDetailed: (input: I) => Promise<D>;
    } | undefined;
    if (!handler) throw new Error(`UnregisteredOperation:${operation.name}`);
    return handler;
  }
  async function runOne<I, O, E, D extends OperationReport<O, E>, A, B>(operation: BusinessOperation<I, O, E, D>, input: NoInfer<I>, capture?: WorkflowCapture<A, B>, execution?: OperationExecutionOptions) {
    const control = execution?.signal ? Object.freeze({ signal: execution.signal }) : undefined;
    if (control?.signal.aborted) throw new ExecutionAborted(operation.name, false, control.signal.reason);
    const handler = entry(operation), context = executions.create(operation.name);
    context?.emit({ kind: 'queued' });
    context?.emit({ kind: 'started' });
    const recorder = capture ? createObservation(capture) : undefined;
    // This entry opts into all explicit instrumented stages, including nested IO.
    // Legacy Workflow/Process capture boundaries retain their existing contract.
    let observe: StageObserver | undefined = recorder ? Object.assign((step: string, value: unknown): StageReceiver => {
      const outer = context?.observe(step, value), selected = recorder.observe(step, value);
      return Object.assign((result: Result<unknown, unknown>) => { selected(result); outer?.(result); },
        { defect: () => { selected.defect?.(); outer?.defect?.(); }, aborted: () => { selected.aborted?.(); outer?.aborted?.(); } });
    }, { live: true as const, scope: context?.observe.scope }) : context?.observe;
    const publications: EventEnvelope[] = [];
    if (!observe && emittedEvents.get(handler)?.length) observe = Object.assign(() => () => {}, { live: true as const });
    if (observe) trackPublications(observe, publications);
    try {
      const detail = await invokeDetailed(handler.runDetailed, input, observe, control);
      const report = publications.length ? { ...detail, publications: Object.freeze(publications), deliveries: [] as readonly EventDelivery[] } : detail;
      context?.steps(report);
      context?.emit({ kind: 'completed', status: report.result.ok ? 'ok' : 'error' });
      return recorder ? { ...report, ...recorder.report() } : report;
    } catch (cause) {
      context?.emit({ kind: 'completed', status: cause instanceof ExecutionDenied ? 'denied' : cause instanceof ExecutionAborted ? 'aborted' : 'defect' });
      throw cause;
    }
  }
  const deliveryListeners = notificationChannel<EventDelivery>();
  function record(deliveries: EventDelivery[], delivery: EventDelivery) {
    const frozen = Object.freeze(delivery); deliveries.push(frozen);
    deliveryListeners.publish(frozen);
  }
  function route(publications: readonly EventEnvelope[]) {
    return runPromise(Effect.gen(function* () {
      const queue = yield* Queue.unbounded<EventEnvelope>();
      yield* Queue.offerAll(queue, publications);
      const deliveries: EventDelivery[] = [];
      let attempts = 0, limited = false;
      yield* Effect.whileLoop({
        while: () => !limited && Queue.sizeUnsafe(queue) > 0,
        body: () => Effect.gen(function* () {
          const envelope = yield* Queue.take(queue), event = events.get(envelope.type);
          if (!event) {
            record(deliveries, { eventId: envelope.id, event: envelope.type, operation: null, status: 'error', error: { kind: 'UnknownEvent' } });
            return;
          }
          const receivers = routes.get(event) ?? [];
          if (!receivers.length) record(deliveries, { eventId: envelope.id, event: envelope.type, operation: null, status: 'external' });
          yield* Effect.forEach(receivers, operation => Effect.gen(function* () {
            if (limited) return;
            if (++attempts > maxDeliveries) {
              limited = true;
              record(deliveries, { eventId: envelope.id, event: envelope.type, operation: null, status: 'limit', error: { kind: 'DeliveryLimitExceeded' } });
              return;
            }
            const consumer = operation as BusinessOperation<unknown, unknown, unknown>;
            // Delivery has its own failure boundary: never replace the already saved result.
            const result = yield* Effect.promise(async () => {
              try { return { kind: 'report' as const, report: await runOne(consumer, snapshotData(envelope.payload)) }; }
              catch (error) { return { kind: 'error' as const, error }; }
            });
            if (result.kind === 'report') {
              const report = result.report;
              record(deliveries, { eventId: envelope.id, event: envelope.type, operation: consumer.name, status: report.result.ok ? 'ok' : 'error', trace: report.trace, ...(!report.result.ok ? { error: report.result.error } : {}) });
              if ('publications' in report) yield* Queue.offerAll(queue, report.publications as readonly EventEnvelope[]);
            } else record(deliveries, { eventId: envelope.id, event: envelope.type, operation: consumer.name, status: result.error instanceof ExecutionDenied ? 'denied' : 'defect', error: result.error });
          }), { discard: true });
        }),
        step: () => {},
      });
      return Object.freeze(deliveries);
    }));
  }
  function executeDetailed<T extends ExecutableOperation, A, B>(operation: T, input: NoInfer<OperationInput<T>>, capture: WorkflowCapture<A, B>, execution?: OperationExecutionOptions): Promise<CapturedDetail<OperationDetail<T>, A, B>>;
  function executeDetailed<T extends ExecutableOperation>(operation: T, input: NoInfer<OperationInput<T>>): Promise<OperationDetail<T>>;
  function executeDetailed<T extends ExecutableOperation>(operation: T, input: NoInfer<OperationInput<T>>, capture: undefined, execution: OperationExecutionOptions): Promise<OperationDetail<T>>;
  async function executeDetailed<I, O, E, D extends OperationReport<O, E>, A, B>(operation: BusinessOperation<I, O, E, D>, input: NoInfer<I>, capture?: WorkflowCapture<A, B>, execution?: OperationExecutionOptions) {
    const report = await runOne(operation, input, capture, execution);
    return 'publications' in report ? { ...report, deliveries: await route(report.publications as readonly EventEnvelope[]) } : report;
  }
  /** Deliver a persisted, host-owned envelope. A decoder is required at this boundary. */
  async function deliver(envelope: EventEnvelope): Promise<Pick<EventReport, 'deliveries'>> {
    const event = events.get(envelope.type);
    if (!event) throw new Error(`UnknownEvent:${envelope.type}`);
    if (!envelope.id.trim()) throw new Error('MissingEventId');
    const decoded = event.decode?.(snapshotData(envelope.payload));
    if (!decoded || !decoded.ok) {
      const deliveries: EventDelivery[] = [];
      record(deliveries, { eventId: envelope.id, event: envelope.type, operation: null, status: 'error', error: decoded && !decoded.ok ? decoded.error : { kind: 'EventDecoderRequired' } });
      return { deliveries: Object.freeze(deliveries) };
    }
    return { deliveries: await route([{ ...envelope, payload: decoded.value }]) };
  }
  function execute<T extends ExecutableOperation>(operation: T, input: NoInfer<OperationInput<T>>, execution?: OperationExecutionOptions): Promise<OperationResult<T>>;
  function execute<I, O, E, D extends OperationReport<O, E>>(operation: BusinessOperation<I, O, E, D>, input: NoInfer<I>, execution?: OperationExecutionOptions): Promise<Result<O, E>> {
    entry(operation);
    return executeDetailed(operation, input, undefined, execution ?? {}).then(report => report.result);
  }
  async function start<S, const T extends ProjectionTable<S>, V, const Q extends RefreshTable<S> = {}>(definition: ViewDefinition<S, T, Q, V>) {
    const session = await startView(definition, {
      async deliver(envelope) {
        const report = await deliver(envelope);
        const affected = report.deliveries.filter(row => row.operation !== null || row.status === 'external').map(row => row.event);
        for (const row of report.deliveries) if (row.status === 'ok') {
          for (const [key, handler] of handlers) if ((key as { name: string }).name === row.operation)
            affected.push(...(emittedEvents.get(handler as object) ?? []).map(event => event.name));
        }
        return { invalidates: [...new Set(affected)] };
      },
      ensure: operation => { entry(operation); },
      eventKnown: event => events.get(event.name) === event,
      invalidates(operation, report) {
        // Conservative read invalidation is not event publication: replay and
        // unknown commit outcomes must still refresh the latest read model.
        const affected = [...(emittedEvents.get(entry(operation)) ?? []).map(event => event.name),
          ...(report?.publications ?? []).map(event => event.type), ...(report?.deliveries ?? []).map(delivery => delivery.event)];
        for (const delivery of report?.deliveries ?? []) if (delivery.status === 'ok') {
          for (const [key, handler] of handlers) if ((key as { name: string }).name === delivery.operation)
            affected.push(...(emittedEvents.get(handler as object) ?? []).map(event => event.name));
        }
        return [...new Set(affected)];
      },
      execute: (operation, input) => executeDetailed(operation, input as never),
    });
    return Object.freeze({ ...session, subscribeExecution: executions.subscribe,
      subscribeDelivery(listener: (delivery: EventDelivery) => void) { return deliveryListeners.subscribe(listener); },
    });
  }
  return Object.freeze({
    subscribeExecution: executions.subscribe,
    subscribeDelivery(listener: (delivery: EventDelivery) => void) { return deliveryListeners.subscribe(listener); },
    deliver,
    start,
    execute,
    executeDetailed,
  });
}
