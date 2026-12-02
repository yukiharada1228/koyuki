import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServerRoot} from 'koyuki/react-server';
import {RefundReviewService,refundReview} from './app.js';
import {SqliteReviews} from './repository.js';
import {reviewRefund,type Policy,type ReviewInput} from './domain.js';
const full={version:'full-v1',fullRefundHours:0,partialRefundHours:0,partialPercent:100} satisfies Policy;
const tiered={version:'tiered-v2',fullRefundHours:48,partialRefundHours:24,partialPercent:50} satisfies Policy;
const input={requestId:'request-1',bookingId:'booking-1',paid:1201,startsAt:72*3600000,cancelledAt:36*3600000} satisfies ReviewInput;
async function setup(){const path=join(mkdtempSync(join(tmpdir(),'koyuki-rc-policy-')),'reviews.sqlite');const reviews=new SqliteReviews(path);const root=createServerRoot();await root.renderAsync(<RefundReviewService reviews={reviews} role="admin" policy={full}/>);return {path,reviews,root,async close(){await root.unmountAsync();reviews.close();}};}

test('pure policy change covers exact boundaries, rounding and invalid values',()=>{
 for(const [hours,amount] of [[48,1201],[47,600],[24,600],[23,0],[-1,0]]){
  const result=reviewRefund({...input,cancelledAt:input.startsAt-hours*3600000},tiered,'admin');assert(result.ok);assert.equal(result.value.amount,amount);
 }
 assert.deepEqual(reviewRefund(input,tiered,'member'),{ok:false,error:'Forbidden'});
 assert.deepEqual(reviewRefund({...input,paid:0},tiered,'admin'),{ok:false,error:'InvalidPayment'});
 assert.deepEqual(reviewRefund(input,{...tiered,partialPercent:NaN},'admin'),{ok:false,error:'InvalidPolicy'});
});

test('committed props change new reviews but never recalculate stored receipts or pending events',async()=>{
 const h=await setup();try{
  const first=await h.root.execute(refundReview,input);assert(first.ok);assert.equal(first.value.amount,1201);
  assert.equal((await h.reviews.deliver(async()=>{throw Error('Offline');})).length,1);
  await h.root.renderAsync(<RefundReviewService reviews={h.reviews} role="admin" policy={tiered}/>);
  assert.deepEqual(await h.root.execute(refundReview,input),first);
  const second=await h.root.execute(refundReview,{...input,requestId:'request-2',bookingId:'booking-2'});assert(second.ok);assert.equal(second.value.amount,600);
  const events:{id:string;amount:number;policyVersion:string}[]=[];
  await h.reviews.deliver(async event=>{events.push(event);});
  assert.deepEqual(events,[{id:'request-1',amount:1201,policyVersion:'full-v1'},{id:'request-2',amount:600,policyVersion:'tiered-v2'}]);
  assert.equal(h.reviews.metrics.saves,2);assert.deepEqual(h.reviews.counts(),{reviews:2,pending:0});
 }finally{await h.close();}
});

test('authorization precedes even an existing receipt lookup',async()=>{
 const h=await setup();try{await h.root.execute(refundReview,input);const lookups=h.reviews.metrics.lookups;
  await h.root.renderAsync(<RefundReviewService reviews={h.reviews} role="member" policy={tiered}/>);
  assert.deepEqual(await h.root.execute(refundReview,input),{ok:false,error:'Forbidden'});
  assert.equal(h.reviews.metrics.lookups,lookups);
 }finally{await h.close();}
});

test('save and receipt failures rollback without notification; invalid business input never saves',async()=>{
 const h=await setup();try{
  for(const fault of ['save','receipt'] as const){h.reviews.faults[fault]=true;await assert.rejects(h.root.execute(refundReview,input));h.reviews.faults[fault]=false;assert.deepEqual(h.reviews.counts(),{reviews:0,pending:0});}
  assert.deepEqual(await h.root.execute(refundReview,{...input,paid:-1}),{ok:false,error:'InvalidPayment'});
  let notified=0;await h.reviews.deliver(async()=>{notified++;});assert.equal(notified,0);assert.equal(h.reviews.metrics.saves,0);
 }finally{await h.close();}
});

test('parallel duplicate requests commit once; changed inputs cannot reuse identity',async()=>{
 const h=await setup();try{
  const results=await Promise.all([h.root.execute(refundReview,input),h.root.execute(refundReview,input)]);assert.deepEqual(results[0],results[1]);assert.equal(h.reviews.metrics.saves,1);
  assert.deepEqual(await h.root.execute(refundReview,{...input,paid:1202}),{ok:false,error:'InputMismatch'});
 }finally{await h.close();}
});

test('database reconnect preserves amount under new policy and recovers pending notification',async()=>{
 const h=await setup();await h.root.execute(refundReview,input);await h.close();
 const reviews=new SqliteReviews(h.path),root=createServerRoot();try{
  await root.renderAsync(<RefundReviewService reviews={reviews} role="admin" policy={tiered}/>);
  const replay=await root.execute(refundReview,input);assert(replay.ok);assert.equal(replay.value.amount,1201);assert.equal(reviews.metrics.saves,0);
  const amounts:number[]=[];await reviews.deliver(async event=>{amounts.push(event.amount);});assert.deepEqual(amounts,[1201]);assert.equal(reviews.counts().pending,0);
 }finally{await root.unmountAsync();reviews.close();}
});

// Compile-time wiring checks also remain in emitted declaration consumers.
export function typeChecks(root:ReturnType<typeof createServerRoot>){
 if(false){
  // @ts-expect-error a booking command is not a refund review
  root.execute(refundReview,{operation:'cancel',id:'booking-1'});
  root.execute(refundReview,input).then(result=>{if(result.ok){const amount:number=result.value.amount;void amount;
   // @ts-expect-error successful amount remains numeric
   const wrong:string=result.value.amount;void wrong;
  }});
 }
}
