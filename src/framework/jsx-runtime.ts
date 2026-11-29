import { h, type Children } from './composition.js';
export { Fragment } from './composition.js';
/** TypeScript's automatic JSX transform; evaluation still happens under Providers.
 * Keys are accepted as composition metadata, not reconciliation or state identity. */
export function jsx<P>(component: (props: P) => Children, props: P, _key?: string | number): h.JSX.Element {
  return h(component, props);
}
export { jsx as jsxs };
export namespace JSX {
  export type ElementType = (props: never) => Children;
  export type Element = h.JSX.Element;
  export interface ElementChildrenAttribute { children: unknown }
  export interface IntrinsicAttributes { readonly key?: string | number }
}
