/** React host integration only; the public root and dispatch API live in react-server.ts. */
import { createContext } from 'react';
import Reconciler from 'react-reconciler';
import { DefaultEventPriority, NoEventPriority } from 'react-reconciler/constants.js';

/** @internal */
export function requireOperationName(name: string) {
  if (typeof name !== 'string' || !name || name !== name.trim())
    throw new TypeError('Operation name must be non-empty without surrounding whitespace');
}
/** @internal */
export function requireOperation(props: { readonly name: string; readonly onExecute: unknown }) {
  requireOperationName(props.name);
  if (typeof props.onExecute !== 'function') throw new TypeError('Operation requires a handler');
}

/** @internal */
export type Props = { readonly name: string; readonly onExecute: (input: unknown) => unknown } & { readonly identity?: object };
/** @internal */
export type Instance = { props: Props; hidden: boolean; children: Instance[] };
/** @internal */
export type Container = { children: Instance[] };
const context = {};
let priority: number = NoEventPriority;
function remove(parent: Container, child: Instance) {
  const index = parent.children.indexOf(child);
  if (index !== -1) parent.children.splice(index, 1);
}
function append(parent: Container, child: Instance) {
  remove(parent, child);
  parent.children.push(child);
}
function insert(parent: Container, child: Instance, before: Instance) {
  remove(parent, child);
  parent.children.splice(parent.children.indexOf(before), 0, child);
}

/** @internal */
export const renderer = Reconciler({
  extraDevToolsConfig: null,
  beforeActiveInstanceBlur() {},
  afterActiveInstanceBlur() {},
  prepareScopeUpdate() {},
  getInstanceFromScope: () => null,
  rendererVersion: '0.1.0',
  rendererPackageName: 'koyuki',
  isPrimaryRenderer: false,
  supportsMutation: true,
  supportsPersistence: false,
  supportsHydration: false,
  supportsMicrotasks: true,
  scheduleMicrotask: queueMicrotask,
  getRootHostContext: () => context,
  getChildHostContext: () => context,
  getPublicInstance: (instance: Instance) => instance,
  prepareForCommit: () => null,
  resetAfterCommit: () => {},
  preparePortalMount: () => {},
  createInstance(type: string, props: Props): Instance {
    if (type !== 'koyuki-operation') throw new Error(`Unsupported Koyuki host element: ${type}`);
    requireOperation(props);
    return { props, hidden: false, children: [] };
  },
  appendInitialChild: append,
  finalizeInitialChildren: () => false,
  shouldSetTextContent: () => false,
  createTextInstance: (): never => { throw new Error('Koyuki does not render text'); },
  scheduleTimeout: setTimeout,
  cancelTimeout: clearTimeout,
  noTimeout: -1,
  appendChild: append,
  appendChildToContainer: append,
  insertBefore: insert,
  insertInContainerBefore: insert,
  removeChild: remove,
  removeChildFromContainer: remove,
  clearContainer(container: Container) { container.children.length = 0; },
  commitUpdate(instance: Instance, _type: string, _old: Props, next: Props) {
    requireOperation(next);
    instance.props = next;
  },
  commitTextUpdate() {},
  resetTextContent() {},
  hideInstance(instance: Instance) { instance.hidden = true; },
  unhideInstance(instance: Instance) { instance.hidden = false; },
  hideTextInstance() {},
  unhideTextInstance() {},
  detachDeletedInstance() {},
  getInstanceFromNode: () => null,
  setCurrentUpdatePriority(value: number) { priority = value; },
  getCurrentUpdatePriority: () => priority,
  resolveUpdatePriority: () => priority || DefaultEventPriority,
  NotPendingTransition: null,
  HostTransitionContext: createContext(null),
  resetFormInstance() {},
  requestPostPaintCallback(callback: (time: number) => void) { setTimeout(() => callback(performance.now()), 0); },
  shouldAttemptEagerTransition: () => false,
  trackSchedulerEvent() {},
  resolveEventType: () => null,
  resolveEventTimeStamp: () => performance.now(),
  maySuspendCommit: () => false,
  maySuspendCommitOnUpdate: () => false,
  maySuspendCommitInSyncRender: () => false,
  preloadInstance: () => true,
  startSuspendingCommit: () => null,
  suspendInstance() {},
  suspendOnActiveViewTransition() {},
  waitForCommitToBeReady: () => null,
  getSuspendedCommitReason: () => null,
  bindToConsole: (_method: string, args: unknown[]) => () => console.error(...args),
});

