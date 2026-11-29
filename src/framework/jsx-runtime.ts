import { h } from './authoring.js';
export { Fragment } from './authoring.js';
/** TypeScript's automatic JSX transform; evaluation still happens under Providers.
 * Keys are accepted as composition metadata, not reconciliation or state identity. */
export function jsx<P>(component: (props: P) => h.JSX.Element, props: P, _key?: string | number): h.JSX.Element {
  return h(component, props);
}
export { jsx as jsxs };
export namespace JSX {
  export type Element = h.JSX.Element;
  export interface ElementChildrenAttribute { children: unknown }
  export interface IntrinsicAttributes { readonly key?: string | number }
}
