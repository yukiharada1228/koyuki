import { jsx } from './jsx-runtime.js';
export { Fragment } from './jsx-runtime.js';
export type { JSX } from './jsx-runtime.js';
/** Development transforms share the same deferred evaluation contract. */
export function jsxDEV<P>(component: (props: P) => import('./authoring.js').h.JSX.Element, props: P,
  key?: string | number, _staticChildren?: boolean, _source?: unknown, _self?: unknown) {
  return jsx(component, props, key);
}
