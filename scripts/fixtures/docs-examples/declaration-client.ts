import{createServerRoot}from'koyuki/react-server';import{submission}from'./out/react-server.js';export function consume(app:ReturnType<typeof createServerRoot>):Promise<number|'InvalidAmount'>{if(false){
// @ts-expect-error wrong input rejected from emitted declaration
app.execute(submission,{amount:'1200'});
}return app.execute(submission,{amount:1200}).then(result=>result.ok?result.value.amount:result.error);}
import{submitForActor}from'./out/react-server.js';
export async function quickStartFromDeclaration():Promise<number|'InvalidAmount'>{
 const result=await submitForActor('employee-1',1200);
 if(false){
 // @ts-expect-error Published example declarations preserve the input type.
 await submitForActor('employee-1','1200');
 }
 return result.ok?result.value.amount:result.error;
}
import{approval,type ExpenseReport}from'./out/expenses/application.js';import type{StorageError}from'./out/expenses/ports.js';import type{Request,Actor,ApprovalError}from'./out/expenses/domain.js';import type{ReplayInputError}from'koyuki';
import{createElement}from'react';import{ExpenseService}from'./out/expenses/application.js';import type{ExpenseRepository}from'./out/expenses/ports.js';
import{ExpenseApplication,health}from'./out/expenses/composition.js';
export function composeApplication(repository:ExpenseRepository,actor:Actor,input:Request){if(false){
// @ts-expect-error The composed component preserves the required notification dependency.
createElement(ExpenseApplication,{repository,actor});
// @ts-expect-error The composed component preserves the validated actor ID.
createElement(ExpenseApplication,{repository,actor:{...actor,id:input.id},notify:async()=>{}});
}return createElement(ExpenseApplication,{repository,actor,notify:async()=>{}});}
export function healthFromDeclaration(root:ReturnType<typeof createServerRoot>):Promise<'ready'>{return root.execute(health,undefined);}
export function composeExpense(repository:ExpenseRepository,actor:Actor,input:Request){if(false){
// @ts-expect-error validated ExpenseId is not ActorId, including in component props
createElement(ExpenseService,{repository,actor:{...actor,id:input.id},notify:async()=>{}});
// @ts-expect-error notification is an explicit service dependency
createElement(ExpenseService,{repository,actor});
}return createElement(ExpenseService,{repository,actor,notify:async()=>{}});}
export function consumeExpense(app:ReturnType<typeof createServerRoot>,input:Request,actor:Actor):Promise<ExpenseReport>{if(false){
// @ts-expect-error ActorId must not be accepted as ExpenseId from emitted declarations
app.execute(approval,{...input,id:actor.id});
}return app.execute(approval,input);}
export async function inferApprovalError(app:ReturnType<typeof createServerRoot>,input:Request){const report=await app.execute(approval,input);if(!report.result.ok){const precise:ApprovalError|StorageError|ReplayInputError=report.result.error;return precise;}}
import{inspectApproval}from'./out/expenses/inspect.js';import type{Loaded,Change}from'./out/expenses/domain.js';import type{Evaluation}from'koyuki/core';
export function inspectFromDeclaration(input:Loaded):Evaluation<Change,ApprovalError>{return inspectApproval(input);}
import{createReplayableSubmission,type SubmissionBoundary}from'./out/replay-reference.js';
import type{Execution}from'koyuki';
export function replayFromDeclaration(boundary:SubmissionBoundary):Promise<Result<Execution<{readonly id:string;readonly version:number}>,'Conflict'|'CommitUnknown'|'LookupUnavailable'|ReplayInputError>>{
 const operation=createReplayableSubmission(boundary);
 if(false){
 // @ts-expect-error A stable requestId is required after declaration emission.
 operation.run({id:'expense-1'});
 }
 return operation.run({id:'expense-1',requestId:'submission-1'});
}
import{verifyToolingExample}from'./out/tooling-check.js';
export async function toolingFromDeclaration(){const result=await verifyToolingExample();const schema:'koyuki.flow.v1'=result.graph.schema;return schema;}
import{parseAmount}from'./out/schema-reference.js';
import{describeSubmission}from'./out/flow-reference.js';
import{exploreSubmission}from'./out/model-reference.js';
import type{SchemaValidationError,FlowGraph}from'koyuki';
import type{ModelExploration}from'koyuki/testing';
export const amountSchemaResult:Promise<Result<number,SchemaValidationError>>=parseAmount('untrusted input');
export const declaredGraph:FlowGraph=describeSubmission().graph;
export const finiteModelResult:ModelExploration<boolean,'submit'>=exploreSubmission();

import{finite_passed,sampling_sampled}from'./out/narrowed-results.js';
export const exploredStates:number=finite_passed({kind:'passed',states:2,transitions:1,maxDepth:1}).states;
export const sampledCases:number=sampling_sampled({kind:'sampled',seed:1,cases:1,transitions:1,shrinkAttempts:0}).cases;
import{previewFromDeclaration}from'./out/study/verify.js';
import{StudyApplication,previewSubmission}from'./out/study/extension.js';
import type{ComponentProps}from'react';
type Same<A,B>=(<T>()=>T extends A?1:2)extends(<T>()=>T extends B?1:2)?true:false;
type RequireTrue<T extends true>=T;
type PreviewSuccess=RequireTrue<Same<Extract<ReturnType<typeof previewSubmission>['result'],{ok:true}>['value'],Change>>;
type PreviewError=RequireTrue<Same<Extract<ReturnType<typeof previewSubmission>['result'],{ok:false}>['error'],SubmissionError>>;
export function studyPropsFromDeclaration(props:ComponentProps<typeof StudyApplication>){if(false){
// @ts-expect-error The task requires an explicit approvalLimit, not an optional default.
const missing:ComponentProps<typeof StudyApplication>={repository:props.repository,actor:props.actor,notify:props.notify};
// @ts-expect-error The approval policy is numeric in the emitted component declaration.
const invalid:ComponentProps<typeof StudyApplication>={...props,approvalLimit:'2000'};
}return props;}

import type{SubmissionError}from'./out/expenses/domain.js';
export function consumeStudy(root:ReturnType<typeof createServerRoot>,input:Loaded):Promise<Evaluation<Change,SubmissionError>>{return previewFromDeclaration(root,input);}
import type{Result}from'koyuki/core';
import{validateAmount}from'./out/result-reference.js';
import{parseJson}from'./out/from-throwable-reference.js';
import{readBudget}from'./out/from-promise-reference.js';
import{validateFirst,validateFields,validateAndTotal}from'./out/validation-reference.js';
import{submitOnce}from'./out/workflow-branch-reference.js';
export const amountResult:Result<number,'InvalidAmount'>=validateAmount(1200);
export const jsonResult:Result<unknown,'InvalidJson'>=parseJson('{}');
export const budgetResult:Promise<Result<number,'BudgetUnavailable'>>=readBudget(async()=>10000)('team-1');
export const firstResult:Result<readonly[number,string],'InvalidAmount'|'PurposeRequired'>=validateFirst({amount:1200,purpose:'Visit'});
export const fieldResult:Result<{readonly amount:number;readonly purpose:string},readonly({readonly field:'amount';readonly error:'InvalidAmount'}|{readonly field:'purpose';readonly error:'PurposeRequired'})[]>=validateFields({amount:1200,purpose:'Visit'});
export function totalFromDeclaration(input:readonly unknown[]):Result<number,readonly{readonly index:number;readonly error:'InvalidAmount'}[]|'TotalOverflow'>{return validateAndTotal.run(input);}
export const branchResult:Result<{readonly kind:'submitted';readonly amount:number},'AlreadySubmitted'>=submitOnce.run({kind:'draft',amount:1200});
if(false){
// @ts-expect-error The JSON boundary takes text, including after declaration emission.
parseJson(1200);
// @ts-expect-error An invalid state cannot enter the narrowed workflow.
submitOnce.run({kind:'approved',amount:1200});
}
import{createSubmissionMutation}from'./out/mutation-reference.js';
import{createSubmissionAction}from'./out/action-reference.js';
import{createBudgetedSubmission}from'./out/process-reference.js';
import{createReceiptDelivery}from'./out/collection-effects-reference.js';
import type{SubmissionPorts,Request as SubmissionRequest}from'./out/submission-reference-ports.js';
import type{Loaded as SubmissionLoaded,Saved}from'./out/submission-reference-domain.js';
export function actionFromDeclaration(ports:SubmissionPorts,input:SubmissionRequest):Promise<Result<Saved,'Missing'|'InvalidAmount'|'SaveFailed'>>{return createSubmissionAction(ports).run(input);}
export function mutationFromDeclaration(ports:SubmissionPorts,input:SubmissionLoaded):Promise<Result<Saved,'InvalidAmount'|'SaveFailed'>>{return createSubmissionMutation(value=>ports.save(value)).run(input);}
export function processFromDeclaration(ports:SubmissionPorts,input:SubmissionRequest):Promise<Result<Saved,'Missing'|'InvalidAmount'|'BudgetUnavailable'|'BudgetExceeded'|'SaveFailed'>>{return createBudgetedSubmission(ports).run(input);}
export function receiptDeliveryFromDeclaration(send:(receipt:string)=>Promise<Result<string,'DeliveryFailed'>>,input:readonly string[]):Promise<Result<readonly string[],readonly{readonly index:number;readonly error:'DeliveryFailed'}[]>>{return createReceiptDelivery(send)(input);}
export function checkActionInput(ports:SubmissionPorts){if(false){
// @ts-expect-error The declared action input is a request, not a domain state.
createSubmissionAction(ports).run({amount:1200});
}}
import { approveWithLimit } from './out/expenses/policy.js';
export async function policyFromDeclaration(limit: number): Promise<ExpenseReport<ApprovalError>['result']> {
  if (false) {
    // @ts-expect-error Policy props keep their numeric type in the emitted declaration.
    await approveWithLimit('5000');
  }
  return (await approveWithLimit(limit)).result;
}

import { inspectApprovalExample } from './out/expenses/inspection-example.js';
export function inspectionExampleFromDeclaration(): Evaluation<Change, ApprovalError> {
  if (false) {
    // @ts-expect-error Only the two declared teaching identities are accepted.
    inspectApprovalExample('administrator');
  }
  return inspectApprovalExample('manager').evaluation;
}

import {double as learnDouble} from './out/positive-reference.js';
import type {Result as LearnResult} from 'koyuki/core';
export function consumeLearnResult(value:number):LearnResult<number,'Invalid'>{
 if(false){
 // @ts-expect-error The emitted Learn operation retains its numeric input.
 learnDouble.run('2');
 }
 return learnDouble.run(value);
}

import {retryBudgetRead} from './out/retry-reference.js';
import type {RetryFailure} from 'koyuki';
export function retryFromDeclaration(read:()=>Promise<Result<number,'BudgetUnavailable'|'Forbidden'>>):Promise<Result<number,'BudgetUnavailable'|'Forbidden'|RetryFailure<'BudgetUnavailable'|'Forbidden'>>>{
 if(false){
 // @ts-expect-error The emitted reader keeps its successful numeric value.
 retryBudgetRead(async()=>({ok:true,value:'10000'}));
 // @ts-expect-error The emitted policy only accepts the declared business failures.
 retryBudgetRead(async()=>({ok:false,error:'Unclassified'}));
 }
 return retryBudgetRead(read)(undefined);
}

import {expenseAudit} from './out/audit-reference.js';
import type {AuditIdentity,AuditChange,AuditRecord} from 'koyuki';
export function auditFromDeclaration(identity:AuditIdentity,change:Omit<AuditChange,'targetType'>):AuditRecord{
 if(false){
 // @ts-expect-error The operation reference must supply its stable name.
 expenseAudit(identity,{id:'expense.approve.v1'},change);
 // @ts-expect-error Versions remain numeric after declaration emission.
 expenseAudit(identity,{name:'expense.approve.v1'},{...change,afterVersion:'2'});
 }
 return expenseAudit(identity,submission,change);
}

import {createBudgetWriter,createAsyncBudgetWriter} from './out/transaction-reference.js';
import type {BudgetUpdate,BudgetSave,BudgetConnection} from './out/transaction-reference.js';
import type {SyncTransactionDriver,TransactionHost} from 'koyuki';
export function syncTransactionFromDeclaration(driver:SyncTransactionDriver,save:(input:BudgetUpdate)=>BudgetSave):(input:BudgetUpdate)=>BudgetSave{
 if(false){
 // @ts-expect-error Synchronous transactions cannot accept an asynchronous save.
 createBudgetWriter(driver,async()=>({ok:true,value:{amount:1000,version:2}}));
 // @ts-expect-error The emitted update retains its numeric version.
 createBudgetWriter(driver,save)({amount:1000,expectedVersion:'1'});
 }
 return createBudgetWriter(driver,save);
}
export function asyncTransactionFromDeclaration(host:TransactionHost<BudgetConnection>):(input:BudgetUpdate)=>Promise<BudgetSave>{
 return createAsyncBudgetWriter(host);
}

import {commandSubmission,useCaseSubmission,requestTargetSubmission,targetSubmission,type DeclarationPorts} from './out/declaration-targets-reference.js';
import {groupedSubmission,submissionBusiness} from './out/declaration-groups-reference.js';
import {submissionDecision} from './out/declaration-rules-reference.js';
export function declarationsFromEmitted(ports:DeclarationPorts,input:SubmissionRequest):readonly Promise<Result<Saved,'Missing'|'InvalidAmount'|'SaveFailed'>>[]{
 if(false){
 // @ts-expect-error A plain use case retains its readonly execution method.
 useCaseSubmission(ports).run=useCaseSubmission(ports).run;
 // @ts-expect-error A group command retains its readonly execution method.
 groupedSubmission(ports).run=groupedSubmission(ports).run;
 // @ts-expect-error A string amount cannot enter the pure declaration.
 submissionDecision.run({amount:'1200',actor:'employee-1'});
 // @ts-expect-error Business operation input retains the request ID type.
 submissionBusiness(ports).submit({id:1200});
 }
 return [commandSubmission(ports).run(input),targetSubmission(ports).run(input),requestTargetSubmission(ports).run(input),useCaseSubmission(ports).run(input),groupedSubmission(ports).run(input),submissionBusiness(ports).submit(input)];
}

import {replayUseCaseDeclaration,replayGroupDeclaration,replayBusinessDeclaration} from './out/declarations-reference-check.js';
import type {Receipt,RequestExecution} from 'koyuki';
export function emittedReplayDeclarations(load:DeclarationPorts['load'],save:(change:import('./out/submission-reference-domain.js').Change,execution:RequestExecution<SubmissionRequest>)=>Promise<Result<Execution<Saved>,'SaveFailed'>>,lookup:(input:SubmissionRequest)=>Result<Receipt<Saved>,'Unavailable'>,input:SubmissionRequest):readonly Promise<Result<Execution<Saved>,'Missing'|'InvalidAmount'|'SaveFailed'|'Unavailable'|ReplayInputError>>[]{
 if(false){
 // @ts-expect-error Replayed use cases preserve readonly run.
 replayUseCaseDeclaration(load,save,lookup).run=replayUseCaseDeclaration(load,save,lookup).run;
 // @ts-expect-error Replayed group commands preserve readonly runDetailed.
 replayGroupDeclaration(load,save,lookup).runDetailed=replayGroupDeclaration(load,save,lookup).runDetailed;
 }
 return [replayUseCaseDeclaration(load,save,lookup).run(input),replayGroupDeclaration(load,save,lookup).run(input),replayBusinessDeclaration(load,save,lookup).submit(input)];
}

import {genericBusiness, genericUseCase, genericGroup, type Ports} from './out/generic-declarations.js';
export function genericRequestsFromDeclarations<I extends {id:string;actor:string}>(ports:Ports<I,'Missing','SaveFailed'>,input:I):readonly Promise<Result<number,string>>[] {
 const operations=genericBusiness(ports);
 if(false){
 // @ts-expect-error The request retains the required actor and generic request fields.
 operations.double({id:'number-1'});
 // @ts-expect-error The original request cannot be replaced with a numeric ID.
 operations.double({id:1,actor:'manager-1'});
 }
 return [operations.double(input),genericUseCase(ports).run(input),genericGroup(ports).run(input)];
}

import {useGenericUseCase,optionalReplay,genericReplay,type ReplayPorts} from './out/generic-declarations.js';
import {DynamicAmountService} from './out/dynamic-operation-reference.js';
export function dynamicComponentFromDeclaration(name:string) {
 if(false) {
  // @ts-expect-error Generated component props preserve the registration name's type.
  createElement(DynamicAmountService,{name:12});
 }
 return createElement(DynamicAmountService,{name});
}
export function useInferredGenericDeclaration<I extends object,LE,SE>(ports:Ports<I,LE,SE>){
 return useGenericUseCase(ports);
}
export function optionalReplayFromDeclaration<I extends object,LE,SE,RE>(ports:ReplayPorts<I,LE,SE>,replay:import('koyuki').ReplayBoundary<I,number,LE|SE|'Invalid',RE>|undefined,input:I){
 return optionalReplay(ports,replay).run(input);
}
export function genericReplayFromDeclaration<R extends import('koyuki').ReplayBoundary<{id:string},number,'Missing'|'SaveFailed'|'Invalid','Unavailable'>|undefined>(ports:ReplayPorts<{id:string},'Missing','SaveFailed'>,replay:R){
 return genericReplay(ports,replay).run({id:'number-1'});
}

import {observeApproval} from './out/execution-trace-reference.js';
const observedApproval = observeApproval(async n => ({ok:true,value:n}));
const observedResult: import('koyuki').Result<number,'InvalidAmount'|'StorageUnavailable'> = await observedApproval.run(1,{executionId:'typed'});
void observedResult;
