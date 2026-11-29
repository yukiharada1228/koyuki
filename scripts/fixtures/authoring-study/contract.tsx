function assert(value: unknown, message = 'Contract assertion'): asserts value { if (!value) throw Error(message); }
namespace assert {
 export function equal(actual: unknown, expected: unknown) { assert(actual === expected, 'Expected equality'); }
 export function deepEqual(actual: unknown, expected: unknown) { assert(JSON.stringify(actual) === JSON.stringify(expected), 'Expected structural equality'); }
 export function notEqual(actual: unknown, expected: unknown) { assert(actual !== expected, 'Expected independent references'); }
 export function notDeepEqual(actual: unknown, expected: unknown) { assert(JSON.stringify(actual) !== JSON.stringify(expected), 'Expected distinct scoped results'); }
}
import * as v from 'valibot';
import {ok,err,type Result,type Execution,type EventEnvelope}from'koyuki';
import {ExpenseSchema,ActorSchema,ActorId,ExpenseId,RequestSchema,withdrawExpense,submitExpense,approveExpense,financeApproveExpense,type Expense}from'./domain.js';
import {createExpenseApp,submission,approval,financeApproval,withdrawal,expenseOperations,selectExpenseOperation,type ExpenseRepository,type StorageError}from'./application.js';
function prior(value:object):unknown {if('previous'in value)return value.previous;if('snapshot'in value)return value.snapshot;return undefined;}
const actor=(id:string)=>v.parse(ActorSchema,{id});
const request=(id:string,requestId:string,expectedVersion=1)=>v.parse(RequestSchema,{id,requestId,expectedVersion,reason:' changed plans '});
const details={id:'one',owner:'employee',manager:'manager',amount:100000,purpose:'Travel',version:1};
const states=[{kind:'draft'},{kind:'submitted',route:{kind:'manager-only'}},{kind:'submitted',route:{kind:'manager-and-finance',financeApprover:'finance'}},{kind:'manager-approved',managerApprovedBy:'manager',financeApprover:'finance'},{kind:'approved',approvedBy:'manager',approval:{kind:'manager-only'}},{kind:'returned',returnedBy:'manager',reason:'fix'}];
for(const state of states)for(const id of ['employee','manager','finance','outsider']){
 const expense=v.parse(ExpenseSchema,{...details,...state}),before=structuredClone(expense),input=request('one','matrix');
 const result=withdrawExpense.run({expense,actor:actor(id),request:input});
 assert.equal(result.ok,id==='employee'&&(expense.kind==='submitted'||expense.kind==='manager-approved'));
 assert.deepEqual(expense,before);
 if(result.ok){const next=result.value.next;assert.equal(next.kind,'withdrawn');assert.equal(next.version,2);
  assert.equal('withdrawnBy'in next&&next.withdrawnBy,id);assert.equal('withdrawalReason'in next&&next.withdrawalReason,'changed plans');
  const previous = prior(next);
  assert(previous);assert.deepEqual(previous,before);assert.notEqual(previous,expense);
  assert(v.safeParse(ExpenseSchema,next).success);
  assert(!withdrawExpense.run({expense:next,actor:actor(id),request:input}).ok);
  assert(!approveExpense.run({expense:next,actor:actor('manager'),request:input}).ok);
  assert(!financeApproveExpense.run({expense:next,actor:actor('finance'),request:input}).ok);
 }
}
for(const amount of [49999,50000,50001]){
 const expense=v.parse(ExpenseSchema,{...details,kind:'draft',amount});
 const result=submitExpense.run({loaded:{expense,actor:actor('employee'),request:request('one','policy')},policy:{kind:'manager-and-finance',threshold:50000,financeApprover:v.parse(ActorId,'finance')}});
 assert(result.ok&&result.value.next.kind==='submitted');assert.equal(result.value.next.route.kind,amount>=50000?'manager-and-finance':'manager-only');
}
function repository(owner='employee'){
 let value=v.parse(ExpenseSchema,{...details,owner,kind:'submitted',route:{kind:'manager-only'}});let saved=0,lookups=0;let lastEvents:readonly EventEnvelope[]=[];
 const receipts=new Map<string,{fingerprint:string;value:Expense}>();
 const port:ExpenseRepository={
  load:async (input,who)=>input.id===value.id?ok({expense:structuredClone(value),actor:who,request:input}):err('Missing'),
  lookup:async(name,input,who)=>{lookups++;const found=receipts.get(name+'/'+input.requestId);return !found?ok({kind:'missing'}):found.fingerprint===JSON.stringify({input,who})?ok({kind:'found',value:structuredClone(found.value)}):err('IdempotencyConflict');},
  save:async(name,change,input,who,events)=>{if(change.expectedVersion!==value.version)return err('Conflict');saved++;value=structuredClone(change.next);lastEvents=events;receipts.set(name+'/'+input.requestId,{fingerprint:JSON.stringify({input,who}),value:structuredClone(value)});return ok({kind:'committed',value});},
 };
 return{port,get:()=>value,stats:()=>({saved,lookups,events:lastEvents})};
}
// Actor is a trusted scoped Provider value, not trusted from repository content.
const east=repository(),west=repository('west-owner');
const wrap=(repo:ReturnType<typeof repository>,_who:string):ExpenseRepository=>repo.port;
const eastApp=createExpenseApp(wrap(east,'employee'),actor('employee'));
const westApp=createExpenseApp(wrap(west,'west-owner'),actor('west-owner'));
assert.equal(selectExpenseOperation('withdraw'),withdrawal);assert(Object.values(expenseOperations).some(item=>item.operation===withdrawal));
const [one,two]=await Promise.all([eastApp.executeDetailed(withdrawal,request('one','same')),westApp.executeDetailed(withdrawal,request('one','same'))]);
for(const report of [one,two])assert(report.result.ok&&report.result.value.kind==='committed');
assert.equal(east.stats().saved,1);assert.equal(west.stats().saved,1);assert.notDeepEqual(east.get(),west.get());
assert(one.attempt?.trace?.some(row=>row.step.toLowerCase().includes('withdraw')));
assert(east.stats().events.length>0);
const replay=await eastApp.execute(withdrawal,request('one','same'));assert(replay.ok&&replay.value.kind==='replayed');assert.equal(east.stats().saved,1);
const different=await eastApp.execute(withdrawal,{...request('one','same'),reason:'different'});assert(!different.ok&&different.error==='IdempotencyConflict');
const failed=repository();const failurePort:ExpenseRepository={...wrap(failed,'employee'),save:async()=>err('StorageUnavailable')};
const failure=await createExpenseApp(failurePort,actor('employee')).executeDetailed(withdrawal,request('one','fail'));assert(!failure.result.ok);assert.equal(failure.publications.length,0);
// A changed prop after submission must not erase the persisted finance gate.
let policyState=v.parse(ExpenseSchema,{...details,kind:'draft',amount:50000});
const policyRepo:ExpenseRepository={load:async(input,who)=>ok({expense:policyState,actor:who,request:input}),lookup:async()=>ok({kind:'missing'}),save:async(_name,change)=>{policyState=change.next;return ok({kind:'committed',value:policyState});}};
const dual={kind:'manager-and-finance' as const,threshold:50000,financeApprover:v.parse(ActorId,'finance')};
const sub=await createExpenseApp(policyRepo,actor('employee'),dual).execute(submission,request('one','sub'));assert(sub.ok);
const managerPort:ExpenseRepository={...policyRepo,load:async(input,who)=>ok({expense:policyState,actor:who,request:input})};
const approved=await createExpenseApp(managerPort,actor('manager'),{kind:'manager-only'}).execute(approval,request('one','manager',2));assert(approved.ok&&approved.value.value.kind==='manager-approved');
function inference(repo:ExpenseRepository){return createExpenseApp(repo,actor('employee')).execute(withdrawal,request('one','typed'));}
type Equal<A,B>=(<T>()=>T extends A?1:2)extends(<T>()=>T extends B?1:2)?true:false;
type DomainFailure = Extract<ReturnType<typeof withdrawExpense.run>,{ok:false}>['error'];
const exact:Equal<Awaited<ReturnType<typeof inference>>,Result<Execution<Expense>,StorageError|DomainFailure|{readonly kind:'ReplayInputNotCloneable'}>>=true;void exact;
if(false){
 // @ts-expect-error ActorId cannot be used as ExpenseId.
 const mixed:v.InferOutput<typeof ExpenseId>=v.parse(ActorId,'employee');void mixed;
 // @ts-expect-error version remains numeric.
 void eastApp.execute(withdrawal,{...request('one','bad'),expectedVersion:'1'});
}
console.log('Independent authoring contract: 24 state/actor cases, pure input, policy boundaries, changed prop, shared registry, Provider isolation, save failure, replay, events, trace and inferred/refused public types passed.');
