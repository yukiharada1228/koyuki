import { pureApproval, pureEffectBridge, type ExpectedApproval } from './declarations/types.js';
const approval:ExpectedApproval=pureApproval;
const returned=approval({expense:{kind:'draft',amount:100},actor:{id:'manager',role:'manager'}});
const program=pureEffectBridge({expense:{kind:'draft',amount:100},actor:{id:'manager',role:'manager'}});
void returned;void program;
if(false){
 // @ts-expect-error Public declarations preserve input types.
 approval({expense:{kind:'draft',amount:'100'},actor:{id:'manager',role:'manager'}});
}
