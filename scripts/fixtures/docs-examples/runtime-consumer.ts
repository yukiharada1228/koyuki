import{verifyDynamicOperationReference}from'./dynamic-operation-reference-check.js';
import { readmeExamples } from './readme-examples.js';
import{verifyReactServerExample}from'./react-server-check.js';
import{submitExpense}from'./playground-domain.js';
import{submitExpense as solvedExpense}from'./challenge-0-solution.js';
import{submitExpense as brokenInteger}from'./challenge-1-initial.js';
import{submitExpense as solvedInteger}from'./challenge-1-solution.js';
import{verifyExpenseLesson}from'./expenses/verify.js';
import{approveWithLimit}from'./expenses/policy.js';
import{verifyExpenseComposition}from'./expenses/verify-composition.js';
import{verifyExpenseInspection}from'./expenses/verify-inspection.js';
import{verifyToolingExample}from'./tooling-check.js';
import{verifyAuthoringStudy}from'./study/verify.js';
import{verifyCoreReference}from'./core-reference-check.js';
import{verifyExecutionReference}from'./execution-reference-check.js';
const {verifyRetryReference}=await import('./retry-reference-check.js');
await verifyRetryReference();
const {verifyAuditReference}=await import('./audit-reference-check.js');
verifyAuditReference();
const {verifyTransactionReference}=await import('./transaction-reference-check.js');
await verifyTransactionReference();
const {verifyDeclarationsReference}=await import('./declarations-reference-check.js');
await verifyDeclarationsReference();
await verifyCoreReference();
await verifyExecutionReference();
const{verifyReplayReference}=await import('./replay-reference-check.js');await verifyReplayReference();
await verifyAuthoringStudy();
for(const amount of [10000,10001,-1,1.5]){const result=solvedExpense.run({kind:'draft',amount});if(amount===10000?(!result.ok||result.value.kind!=='submitted'):result.ok||result.error!=='InvalidAmount')throw Error('Challenge solution boundary failed: '+amount);}
if(!brokenInteger.run({kind:'draft',amount:1.5}).ok)throw Error('Integer challenge no longer demonstrates its stated bug');
for(const amount of [1200,10001,1.5,-1,0,Infinity,NaN,Number.MAX_SAFE_INTEGER+1]){
 const report=solvedInteger.inspect({kind:'draft',amount});
 const valid=amount===1200||amount===10001;
 if(valid?(!report.result.ok||report.result.value.amount!==amount):report.result.ok||report.result.error!=='InvalidAmount')throw Error('Integer challenge solution failed: '+amount);
 if(!valid&&report.trace.some(step=>step.step==='submit'))throw Error('Rejected amount reached submit');
}
verifyExpenseInspection();
await verifyToolingExample();
await verifyReactServerExample();
await verifyDynamicOperationReference();
await verifyExpenseComposition();
const deniedPolicy=await approveWithLimit(2000);
if(deniedPolicy.result.ok||deniedPolicy.result.error!=='ApprovalLimit'||deniedPolicy.saves!==0||deniedPolicy.notifications!==0)throw Error('Policy rejection saved or notified');
const approvedPolicy=await approveWithLimit(5000);
if(!approvedPolicy.result.ok||approvedPolicy.result.value.value.kind!=='approved'||approvedPolicy.saves!==1||approvedPolicy.notifications!==1)throw Error('Policy props did not reach the operation');
for (const loadReadme of readmeExamples) {
 const {submitForActor}=await loadReadme();
 const accepted=await submitForActor('employee-1',1200);
 if(!accepted.ok||accepted.value.kind!=='submitted'||accepted.value.actor!=='employee-1'||accepted.value.amount!==1200)throw Error('README submission failed');
 const rejected=await submitForActor('employee-1',-1);
 if(rejected.ok||rejected.error!=='InvalidAmount')throw Error('README validation was bypassed');
}
const accepted=submitExpense.run({kind:'draft',amount:1200}),rejected=submitExpense.run({kind:'draft',amount:-1});
if(!accepted.ok||accepted.value.amount!==1200||rejected.ok||rejected.error!=='InvalidAmount')throw Error('Playground contract failed');
const expense=await verifyExpenseLesson();
if(expense.saves!==4||expense.delivered!==4)throw Error('Expense lesson failed');
const {verifyGenericDeclarations}=await import('./generic-declarations.js');
await verifyGenericDeclarations();

const {verifyExecutionTrace}=await import('./execution-trace-check.js');
await verifyExecutionTrace();
