/** @jsx h */
import { h, Fragment } from 'koyuki';
function Step<I,O>({run}:{run:(input:I)=>O}) { void run;return <Fragment/>; }
function Flow({children}:{children:h.JSX.Element|readonly h.JSX.Element[]}){return <Fragment>{children}</Fragment>;}
// Both props are individually well typed, but JSX erases their connection types.
// Do NOT use this accepted tree as an executable typed workflow.
export const notAConnectivityProof=<Flow><Step run={(n:number)=>n+1}/><Step run={(s:string)=>s.toUpperCase()}/></Flow>;
