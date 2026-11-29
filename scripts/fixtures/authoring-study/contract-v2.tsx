import './maintainer-contract.js';
import * as v from 'valibot';
import{ExpenseSchema,ActorSchema,RequestSchema,withdrawExpense}from'./domain.js';
const details={id:'one',owner:'employee',manager:'manager',amount:100000,purpose:'Travel',version:1};
const expense=v.parse(ExpenseSchema,{...details,kind:'submitted',route:{kind:'manager-only'}});
const result=withdrawExpense.run({expense,actor:v.parse(ActorSchema,{id:'employee'}),request:v.parse(RequestSchema,{id:'one',requestId:'empty',expectedVersion:1,reason:'   '})});
if(!result.ok||result.value.next.kind!=='withdrawn'||result.value.next.withdrawalReason!=='')throw Error('OptionalReasonContract');
if(!('previous'in result.value.next)||v.safeParse(ExpenseSchema,{...result.value.next,previous:{...details,kind:'draft'}}).success)throw Error('PendingSnapshotSchemaContract');
console.log('Clarified v2 contract: optional reason and pending-only previous Schema passed.');
