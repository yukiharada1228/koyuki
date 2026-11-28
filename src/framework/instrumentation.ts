import type { OperationExecutionOptions } from './execution-control.js';
import type { StageObserver } from './workflow.js';
interface ObservedDetail<I, R> {
  readonly withObservation: (input: I, observe: StageObserver, control?: OperationExecutionOptions) => Promise<R>;
}
function isObserved<I, R>(fn: (input: I, control?: OperationExecutionOptions) => Promise<R>): fn is typeof fn & ObservedDetail<I, R> {
  return 'withObservation' in fn && typeof fn.withObservation === 'function';
}
/** A first-class diagnostic capability on the captured function. No global callback registry. */
export function registerDetailed<F extends (...args: never[]) => unknown, I, R>(fn: F, perform: (input: I, observe: StageObserver, control?: OperationExecutionOptions) => Promise<R>): F {
  return Object.assign(fn, { withObservation: perform });
}
export function inheritDetailed<F extends (...args: never[]) => unknown>(fn: F, source: Function): F {
  if ('withObservation' in source && typeof source.withObservation === 'function') Object.assign(fn, { withObservation: source.withObservation });
  return fn;
}
export function bindDetailedFunction<I, R>(owner: object, original: (input: I) => Promise<R>): (input: I) => Promise<R> {
  return inheritDetailed(original.bind(owner), original);
}
export function bindDetailed<I, R>(owner: { readonly runDetailed: (input: I) => Promise<R> }): (input: I) => Promise<R> {
  return bindDetailedFunction(owner, owner.runDetailed);
}
export async function invokeDetailed<I, R>(fn: (input: I, control?: OperationExecutionOptions) => Promise<R>, input: I, observe?: StageObserver, control?: OperationExecutionOptions): Promise<R> {
  // Selected-value capture retains its existing opaque IO boundary contract.
  const detailed = (observe?.live || control?.signal) && isObserved(fn) ? fn : undefined;
  const observer: StageObserver = observe ?? Object.assign(() => () => {}, { live: true as const });
  return detailed ? detailed.withObservation(input, observer, control) : fn(input, control);
}
