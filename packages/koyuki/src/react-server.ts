/** A live, non-DOM React root. Business effects run in operation handlers, never render. */
import { createElement, type ReactElement, type ReactNode } from 'react';
import { ConcurrentRoot } from 'react-reconciler/constants.js';
import { renderer, requireOperation, requireOperationName, type Props, type Instance, type Container } from './react-host.js';

export interface ServerOperationProps<Input, Output> {
  readonly name: string;
  readonly onExecute: (input: Input) => Output;
}

/** Register an operation for the lifetime of its committed React component. */
export function ServerOperation<Input, Output>(props: ServerOperationProps<Input, Output>): ReactElement {
  requireOperation(props);
  return createElement('koyuki-operation', props);
}

// Type-only variance witness: no runtime symbol, registry or persistent identity.
declare const operationTypes: unique symbol;

/** A reusable typed identity, shared by JSX registration and dispatch. */
export interface ServerOperationDefinition<Input, Output> {
  /** Prevent assignment from changing the operation input or promised output. */
  readonly [operationTypes]?: (input: Input) => Output;
  readonly name: string;
  readonly Component: (props: { readonly onExecute: (input: Input) => Output }) => ReactElement;
}

export function defineServerOperation<Input, Output>(name: string): ServerOperationDefinition<Input, Output> {
  requireOperationName(name);
  function Component(props: { readonly onExecute: (input: Input) => Output }) {
    return createElement('koyuki-operation', { name, onExecute: props.onExecute, identity: definition });
  }
  const definition = Object.freeze({ name, Component });
  return definition;
}


export interface ServerRootOptions {
  readonly strictMode?: boolean;
  readonly onError?: (error: unknown) => void;
}

/** Each root owns its own state and registry. Unmount explicitly when its service ends. */
export function createServerRoot(options: ServerRootOptions = {}) {
  const container: Container = { children: [] };
  let disposed = false;
  const pending = new Set<(error: unknown) => void>();
  let unmountCompletion: Promise<void> | undefined;
  const report = (error: unknown) => {
    if (options.onError) options.onError(error);
    else console.error(error);
  };
  const uncaught = (error: unknown) => {
    for (const reject of [...pending]) reject(error);
    pending.clear();
    report(error);
  };
  const root = renderer.createContainer(container, ConcurrentRoot, null,
    options.strictMode ?? false, null, '', uncaught, report, report, () => {}, null);
  function ensureLive() {
    if (disposed) throw new Error('Koyuki root is unmounted');
  }
  function registry() {
    const operations = new Map<string, Props>();
    function visit(nodes: Instance[]) {
      for (const node of nodes) {
        if (node.hidden) continue;
        if (operations.has(node.props.name)) throw new Error(`Duplicate operation: ${node.props.name}`);
        operations.set(node.props.name, node.props);
        visit(node.children);
      }
    }
    visit(container.children);
    return operations;
  }
  async function dispatch(name: string, input: unknown, identity?: object): Promise<unknown> {
    ensureLive();
    const operation = registry().get(name);
    if (!operation) throw new Error(`Unknown operation: ${name}`);
    if (identity && operation.identity !== identity) {
      throw new Error(`Operation identity mismatch: ${name}`);
    }
    return operation.onExecute(input);
  }
  function execute<Input, Output>(operation: ServerOperationDefinition<Input, Output>, input: NoInfer<Input>): Promise<Awaited<Output>>;
  async function execute(operation: { readonly name: string }, input: unknown): Promise<unknown> {
    if (typeof operation !== 'object' || operation === null)
      throw new TypeError('execute requires an operation declaration; use executeByName for external names');
    return dispatch(operation.name, input, operation);
  }
  /** Explicit untyped boundary; callers validate external names and input. */
  async function executeByName(name: string, input: unknown): Promise<unknown> {
    return dispatch(name, input);
  }
  function commitAsync(children: ReactNode): Promise<void> {
    return new Promise((resolve, reject) => {
      pending.add(reject);
      try {
        renderer.updateContainer(children, root, null, () => queueMicrotask(() => {
          pending.delete(reject);
          try { registry(); resolve(); }
          catch (error) { reject(error); }
        }));
      } catch (error) { pending.delete(reject); reject(error); }
    });
  }
  function unmountAsync(): Promise<void> {
    if (unmountCompletion) return unmountCompletion;
    disposed = true;
    return unmountCompletion = commitAsync(null);
  }
  return {
    /** Resolve at commit with unique active operations; reject on invalid registration or render errors. */
    renderAsync(children: ReactNode): Promise<void> {
      try { ensureLive(); } catch (error) { return Promise.reject(error); }
      return commitAsync(children);
    },
    unmountAsync,
    /** Schedule a React update; use React act in tests to await commits and effects. */
    render(children: ReactNode, onCommit?: () => void): void {
      ensureLive();
      renderer.updateContainer(children, root, null, () => {
        try { registry(); }
        catch (error) { report(error); return; }
        onCommit?.();
      });
    },
    listOperations(): readonly string[] {
      ensureLive();
      return [...registry().keys()];
    },
    /** Dispatch to the currently committed handler. In-flight calls retain that handler. */
    execute,
    executeByName,
    unmount(onCommit?: () => void): void {
      const completion = unmountAsync();
      void completion.then(onCommit, report);
    },
  };
}
