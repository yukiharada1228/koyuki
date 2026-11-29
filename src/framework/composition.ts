import * as EffectContext from 'effect/Context';
import * as Option from 'effect/Option';
import type { Result } from './result.js';
import type { BusinessEvent } from './wiring.js';
import type { ExecutionScopeOptions } from './operation-runtime.js';
export type ExecutionGuard = (operation: Readonly<{ name: string }>) => Result<void, unknown> | Promise<Result<void, unknown>>;
export type Node = Readonly<{ evaluate: () => void }>;
export type Children = Node | readonly Children[] | null | undefined | boolean;
/** @internal */
interface Frame { values: EffectContext.Context<never>; handlers: Map<object, unknown>; names: Set<string>; events: Map<string, BusinessEvent<never>>; routes: Map<object, object[]>; collect?: BusinessEvent<never>[]; guards?: readonly ExecutionGuard[]; scope?: ExecutionScopeOptions }
let current: Frame | undefined;
/** @internal */
export function frame(): Frame {
  if (!current) throw new Error('HooksRequireComponentEvaluation');
  return current;
}
/** @internal */
export function within<R>(scope: Frame, evaluate: () => R): R {
  const previous = current;
  current = scope;
  try { return evaluate(); } finally { current = previous; }
}
/** @internal */
export function visit(children: Children): void {
  if (children == null || typeof children === 'boolean') return;
  if ('evaluate' in children) { children.evaluate(); return; }
  for (const child of children) visit(child);
}
export function h<P>(component: (props: P) => Children, props: P, ...children: Children[]): Node {
  // Defer component evaluation until the enclosing Providers have established scope.
  return { evaluate: () => visit(component({ ...props, ...(children.length ? { children } : {}) })) };
}
export namespace h { export namespace JSX {
  export type ElementType = (props: never) => Children;
  export type Element = Node;
  export interface ElementChildrenAttribute { children: unknown }
  export interface IntrinsicAttributes { readonly key?: string | number }
} }
/** Group sibling operations without introducing another dependency scope. */
export function Fragment({ children }: { children?: Children }): Node {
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
