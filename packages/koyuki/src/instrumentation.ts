import type { StageObserver } from './workflow.js';
interface ObservedDetail<I, R> {
  readonly withObservation: (input: I, observe: StageObserver) => Promise<R>;
}
function isObserved<I, R>(fn: (input: I) => Promise<R>): fn is typeof fn & ObservedDetail<I, R> {
  return 'withObservation' in fn && typeof fn.withObservation === 'function';
}
/** A first-class diagnostic capability on the captured function. No global callback registry. */
export function registerDetailed<F extends (...args: never[]) => unknown, I, R>(fn: F, perform: (input: I, observe: StageObserver) => Promise<R>): F {
  return Object.assign(fn, { withObservation: perform });
}
export function inheritDetailed<F extends (...args: never[]) => unknown>(fn: F, source: Function): F {
  if ('withObservation' in source && typeof source.withObservation === 'function') Object.assign(fn, { withObservation: source.withObservation });
  return fn;
}
export function bindDetailed<I, R>(owner: { readonly runDetailed: (input: I) => Promise<R> }): (input: I) => Promise<R> {
  const original = owner.runDetailed;
  return inheritDetailed(original.bind(owner), original);
}
export async function invokeDetailed<I, R>(fn: (input: I) => Promise<R>, input: I, observe?: StageObserver): Promise<R> {
  // Legacy capture stays opaque; nested capture is an explicit per-request opt-in.
  if ((observe?.live || observe?.nested) && isObserved(fn)) return fn.withObservation(input, observe);
  return fn(input);
}
