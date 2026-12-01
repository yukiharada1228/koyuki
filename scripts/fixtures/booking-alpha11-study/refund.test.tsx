import {test} from 'node:test';import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync} from 'node:fs';import {join} from 'node:path';
import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {SqliteBookings} from './repository.js';import {MockPayments} from './mock-payments.js';
import {startRefundService,refundRequested,refundOnCancellation} from './refund.js';
import {creation,change,cancellation} from './app.js';
import {actor,now,createInput,changeInput,cancelInput} from './fixtures.js';
import {bookingEvents,type Notification} from './ports.js';
import {refundForCancellation} from './refund-domain.js';
async function setup(options:{directory?:string;notify?:(e:Notification)=>Promise<void>}={}){
 mkdirSync('evidence',{recursive:true});const directory=options.directory??mkdtempSync('evidence/refund-');
 const repository=new SqliteBookings(join(directory,'bookings.sqlite')),payments=new MockPayments(join(directory,'payments.sqlite'));
 const delivered:Notification[]=[];const props={repository,actor:actor(),clock:()=>now,cancellationHours:24,notify:options.notify??(async(e:Notification)=>{delivered.push(e);})};
 const root=await startRefundService(props,payments);
 return {directory,repository,payments,root,props,delivered,async close(){await root.unmountAsync();repository.close();payments.close();}};
}

test('only a saved cancellation requests the prepaid refund; other events never refund',async()=>{
 const h=await setup();try{
  h.payments.charge(createInput().id,actor(),1200);
  await h.root.execute(creation,createInput());await h.root.execute(change,changeInput());assert.equal(h.payments.metrics.attempts,0);
  const result=await h.root.execute(cancellation,cancelInput('one','cancel',2));assert(result.result.ok);assert.deepEqual(result.deliveryFailures,[]);
  assert.equal(h.repository.read(createInput().id)?.kind,'cancelled');assert.equal(h.payments.count(),1);assert.equal(h.payments.metrics.effects,1);assert.equal(h.repository.counts().pending,0);
  assert.equal(h.delivered.at(-1)?.type,refundOnCancellation.event.type);
 }finally{await h.close();}
});

test('business rejection, save failure and receipt rollback never reach payments',async()=>{
 const h=await setup();try{
  h.payments.charge(createInput().id,actor(),1200);await h.root.execute(creation,createInput());
  const denied=await h.root.execute(cancellation,{...cancelInput(),expectedVersion:2});assert(!denied.result.ok);
  h.repository.faults.save=true;const failed=await h.root.execute(cancellation,cancelInput());assert(!failed.result.ok);
  h.repository.faults.save=false;h.repository.faults.receipt=true;const rolledBack=await h.root.execute(cancellation,cancelInput());assert(!rolledBack.result.ok);
  assert.equal(h.repository.read(createInput().id)?.kind,'booked');assert.equal(h.payments.metrics.attempts,0);assert.equal(h.repository.counts().outbox,1);
 }finally{await h.close();}
});

test('refund failure keeps cancellation committed and replay retries the pending outbox',async()=>{
 const h=await setup();try{
  h.payments.charge(createInput().id,actor(),1200);await h.root.execute(creation,createInput());h.payments.faults.unavailable=true;
  const first=await h.root.execute(cancellation,cancelInput());assert(first.result.ok&&first.result.value.kind==='committed');assert.equal(first.deliveryFailures.length,1);assert.equal(h.repository.counts().pending,1);assert.equal(h.payments.count(),0);
  h.payments.faults.unavailable=false;const replay=await h.root.execute(cancellation,cancelInput());assert(replay.result.ok&&replay.result.value.kind==='replayed');assert.equal(replay.attempt,null);assert.equal(h.repository.metrics.commits,2);assert.equal(h.payments.count(),1);assert.equal(h.repository.counts().pending,0);
 }finally{await h.close();}
});

test('payment response loss recovers after both databases reopen without a second refund',async()=>{
 const first=await setup();const directory=first.directory;
 try{first.payments.charge(createInput().id,actor(),1200);await first.root.execute(creation,createInput());first.payments.faults.afterRefund=true;const result=await first.root.execute(cancellation,cancelInput());assert(result.result.ok);assert.equal(result.deliveryFailures.length,1);assert.equal(first.payments.count(),1);assert.equal(first.repository.counts().pending,1);}finally{await first.close();}
 const restarted=await setup({directory});try{
  const replay=await restarted.root.execute(cancellation,cancelInput());assert(replay.result.ok&&replay.result.value.kind==='replayed');assert.equal(restarted.repository.metrics.saveAttempts,0);assert.equal(restarted.payments.metrics.effects,0);assert.equal(restarted.payments.count(),1);assert.equal(restarted.repository.counts().pending,0);
 }finally{await restarted.close();}
});

test('ack and downstream notification failures may redeliver but never refund twice',async()=>{
 let notifyFails=false;const h=await setup({notify:async()=>{if(notifyFails)throw Error('NotificationOffline');}});try{
  h.payments.charge(createInput().id,actor(),1200);await h.root.execute(creation,createInput());notifyFails=true;
  const result=await h.root.execute(cancellation,cancelInput());assert(result.result.ok);assert.equal(result.deliveryFailures.length,1);assert.equal(h.payments.count(),1);
  notifyFails=false;h.repository.faults.ack=true;await h.root.execute(cancellation,cancelInput());assert.equal(h.repository.counts().pending,1);
  h.repository.faults.ack=false;await Promise.all([h.root.execute(cancellation,cancelInput()),h.root.execute(cancellation,cancelInput())]);
  assert.equal(h.payments.count(),1);assert.equal(h.payments.metrics.effects,1);assert.equal(h.repository.metrics.commits,2);assert.equal(h.repository.counts().pending,0);
 }finally{await h.close();}
});

test('provider rejects changed input for a reused key and distinct keys for the same full refund',async()=>{
 const h=await setup();try{
  h.payments.charge(createInput().id,actor(),1200);const input={idempotencyKey:'provider-test',bookingId:createInput().id,owner:actor()};
  const first=await h.root.execute(refundRequested,input);assert(first.ok);assert.equal(first.value.amount,1200);
  assert.deepEqual(await h.root.execute(refundRequested,input),first);
  assert.deepEqual(await h.root.execute(refundRequested,{...input,owner:actor('bob')}),{ok:false,error:'RefundConflict'});
  assert.deepEqual(await h.root.execute(refundRequested,{...input,idempotencyKey:'other'}),{ok:false,error:'RefundConflict'});assert.equal(h.payments.count(),1);
 }finally{await h.close();}
});

test('pure event mapping rejects non-cancellations and uses stable declarations',()=>{
 const created={id:'event',type:bookingEvents.created.type,booking:{id:createInput().id,owner:actor(),title:'test',room:'A',startsAt:now+1,kind:'booked',version:1}} satisfies Notification;
 assert.throws(()=>refundForCancellation(created),/ExpectedCancelledBooking/);
 assert.throws(()=>refundForCancellation({...created,type:bookingEvents.cancelled.type}),/ExpectedCancelledBooking/);
 const cancelled={...created,type:bookingEvents.cancelled.type,booking:{...created.booking,kind:'cancelled'}} satisfies Notification;
 assert.deepEqual(refundOnCancellation.input(cancelled),{idempotencyKey:refundRequested.name+':event',bookingId:created.booking.id,owner:actor()});
});


test('a killed process restarts from durable receipts and provider state without a second refund',()=>{
 mkdirSync('evidence',{recursive:true});const directory=mkdtempSync('evidence/refund-process-');
 const source=import.meta.url.endsWith('.tsx');const child=fileURLToPath(new URL(source?'./refund-restart.tsx':'./refund-restart.js',import.meta.url));
 const prefix=source?['--import','tsx']:[];
 const crashed=spawnSync(process.execPath,[...prefix,child,'crash',directory],{encoding:'utf8',timeout:15000});
 assert.equal(crashed.signal,'SIGKILL',crashed.stderr);assert.equal(crashed.error,undefined);
 const recovered=spawnSync(process.execPath,[...prefix,child,'recover',directory],{encoding:'utf8',timeout:15000});
 assert.equal(recovered.status,0,recovered.stdout+recovered.stderr);
 const result:unknown=JSON.parse(readFileSync(join(directory,'after-restart.json'),'utf8'));
 assert(result&&typeof result==='object'&&'refunds'in result&&'newRefunds'in result&&'newSaves'in result&&'pending'in result);
 assert.equal(result.refunds,1);assert.equal(result.newRefunds,0);assert.equal(result.newSaves,0);assert.equal(result.pending,0);
});
