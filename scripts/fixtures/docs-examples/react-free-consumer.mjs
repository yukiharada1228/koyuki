const{submitExpense,parseActor,parseRequest}=await import('./out/expenses/domain.js');
const actor=parseActor({id:'owner',role:'employee'}),request=parseRequest({id:'expense',requestId:'r',expectedVersion:1});
if(!actor.ok||!request.ok)throw Error('Domain parser failed');
const result=submitExpense.run({expense:{id:request.value.id,owner:actor.value.id,manager:actor.value.id,kind:'draft',amount:1200,purpose:'Visit',version:1},actor:actor.value,request:request.value,approvalLimit:10000});
if(!result.ok||result.value.expense.kind!=='submitted')throw Error('Independent domain failed');
const{submit}=await import('./out/react-server-domain.js');
const valid=submit.run({amount:1200,actor:'owner'}),invalid=submit.run({amount:-1,actor:'owner'});
if(!valid.ok||valid.value.kind!=='submitted'||valid.value.actor!=='owner'||invalid.ok||invalid.error!=='InvalidAmount')throw Error('Independent Quick Start domain failed');
const{verifyToolingExample}=await import('./out/tooling-check.js');
await verifyToolingExample();
const{verifyExpenseInspection}=await import('./out/expenses/verify-inspection.js');verifyExpenseInspection();
const{verifyCoreReference}=await import('./out/core-reference-check.js');await verifyCoreReference();
const{verifyExecutionReference}=await import('./out/execution-reference-check.js');await verifyExecutionReference();
const{verifyReplayReference}=await import('./out/replay-reference-check.js');await verifyReplayReference();

const {verifyRetryReference}=await import('./out/retry-reference-check.js');await verifyRetryReference();
const {verifyAuditReference}=await import('./out/audit-reference-check.js');verifyAuditReference();
const {verifyTransactionReference}=await import('./out/transaction-reference-check.js');await verifyTransactionReference();
const {verifyDeclarationsReference}=await import('./out/declarations-reference-check.js');await verifyDeclarationsReference();
