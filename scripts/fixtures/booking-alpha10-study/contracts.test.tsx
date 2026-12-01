import {test} from 'node:test';import assert from 'node:assert/strict';
import {creation,change,cancellation,BookingService,startService} from './app.js';
import {SqliteBookings} from './repository.js';
import {createBookingUseCase} from './use-case.js';
import {actor,createInput,changeInput,cancelInput,now,setup} from './test-support.js';

test('all operations save exactly once and repeat requests replay without saving',async()=>{
 const h=await setup();try{
  for(const [op,input,expected]of [[creation,createInput(),'booked']] as const){const r=await h.root.execute(op,input);assert(r.result.ok&&r.result.value.kind==='committed');assert.equal(r.result.value.value.kind,expected);}
  const edited=await h.root.execute(change,changeInput());assert(edited.result.ok);assert.equal(edited.result.value.value.title,'Revised');
  const cancelled=await h.root.execute(cancellation,cancelInput('one','cancel',2));assert(cancelled.result.ok);assert.equal(cancelled.result.value.value.kind,'cancelled');
  assert.equal(h.repository.metrics.commits,3);assert.equal(h.delivered.length,3);assert.deepEqual(h.repository.counts(),{bookings:1,receipts:3,outbox:3,pending:0});
  for(const r of [await h.root.execute(creation,createInput()),await h.root.execute(change,changeInput()),await h.root.execute(cancellation,cancelInput('one','cancel',2))]){assert(r.result.ok&&r.result.value.kind==='replayed');assert.equal(r.attempt,null);}
  assert.deepEqual((await h.root.execute(change,{...changeInput(),title:'Other'})).result,{ok:false,error:'IdempotencyConflict'});
  assert.deepEqual((await h.root.execute(cancellation,cancelInput('one','cancel',3))).result,{ok:false,error:'IdempotencyConflict'});
  assert.equal(h.repository.metrics.saveAttempts,3);assert.equal(h.delivered.length,3);
 }finally{await h.close();}
});
test('business failures stop before saving or notification and trace/capture identify failed rule',async()=>{
 const h=await setup();try{
  const invalid=await h.root.execute(creation,{...createInput(),startsAt:now});assert.deepEqual(invalid.result,{ok:false,error:'InvalidSchedule'});assert.equal(h.repository.metrics.saveAttempts,0);assert.equal(h.delivered.length,0);
  assert(invalid.attempt?.trace?.some(t=>t.step==='validate-booking'&&t.status==='error'));
  assert(invalid.selected.some(t=>t.step==='validate-booking'&&t.phase==='result'&&t.value==='InvalidSchedule'));
  assert(invalid.selected.some(t=>t.step==='validate-booking'&&t.phase==='input'&&t.value==='create@v0'));
  await h.root.execute(creation,createInput());
  const bob=await startService({...h.props,actor:actor('bob')});try{const denied=await bob.execute(change,changeInput());assert.deepEqual(denied.result,{ok:false,error:'Forbidden'});}finally{await bob.unmountAsync();}
  assert.equal(h.repository.metrics.commits,1);
 }finally{await h.close();}
});
test('props can change cancellation deadline without changing the workflow',async()=>{
 const h=await setup({hours:73});try{
  await h.root.execute(creation,createInput());
  const denied=await h.root.execute(cancellation,cancelInput());assert.deepEqual(denied.result,{ok:false,error:'TooLate'});
  await h.root.renderAsync(<BookingService {...h.props} cancellationHours={24}/>);
  const allowed=await h.root.execute(cancellation,cancelInput());assert(allowed.result.ok);
 }finally{await h.close();}
});
test('CAS rejects two different concurrent changes, each with a different request ID',async()=>{
 const h=await setup();try{
  await h.root.execute(creation,createInput());
  const other=await setup({filename:h.filename});
  let reports;try{reports=await Promise.all([h.root.execute(change,changeInput('one','left')),other.root.execute(change,{...changeInput('one','right'),title:'Other'})]);
  assert.equal(h.repository.metrics.commits+other.repository.metrics.commits,2);
  }finally{await other.close();}
  assert.equal(reports.filter(r=>r.result.ok).length,1);assert.equal(reports.filter(r=>!r.result.ok&&r.result.error==='Conflict').length,1);
  assert.equal(h.repository.read(createInput().id)?.version,2);
 }finally{await h.close();}
});
test('simultaneous duplicates have one commit; operation and all changed fields enter fingerprint',async()=>{
 const h=await setup();try{
  const rs=await Promise.all([h.root.execute(creation,createInput()),h.root.execute(creation,createInput())]);assert(rs.every(r=>r.result.ok));assert.equal(h.repository.metrics.commits,1);assert.equal(h.repository.counts().receipts,1);
  for(const altered of [{...createInput(),title:'Other'},{...createInput(),startsAt:now+100000},{...createInput(),room:'B'}])assert.deepEqual((await h.root.execute(creation,altered)).result,{ok:false,error:'IdempotencyConflict'});
  assert.deepEqual((await h.root.execute(cancellation,cancelInput('one',createInput().requestId))).result,{ok:false,error:'IdempotencyConflict'});
 }finally{await h.close();}
});
test('receipt SQL failure rolls the state and outbox back with no notification',async()=>{
 const h=await setup();try{
  h.repository.faults.receipt=true;const r=await h.root.execute(creation,createInput());assert.deepEqual(r.result,{ok:false,error:'StorageUnavailable'});assert.equal(h.repository.metrics.rollbacks,1);assert.deepEqual(h.repository.counts(),{bookings:0,receipts:0,outbox:0,pending:0});assert.equal(h.delivered.length,0);
  h.repository.faults.receipt=false;await h.root.execute(creation,createInput());
  h.repository.faults.receipt=true;const update=await h.root.execute(change,changeInput());assert(!update.result.ok);assert.equal(h.repository.read(createInput().id)?.title,'Planning');assert.equal(h.repository.read(createInput().id)?.version,1);assert.equal(h.repository.counts().receipts,1);
 }finally{await h.close();}
});
test('save failure prevents delivery, while notification failure keeps a committed business result',async()=>{
 const h=await setup({notify:async()=>{throw Error('MailUnavailable');}});try{
  h.repository.faults.save=true;const failed=await h.root.execute(creation,createInput());assert(!failed.result.ok);assert.equal(h.repository.counts().outbox,0);
  h.repository.faults.save=false;const committed=await h.root.execute(creation,createInput());assert(committed.result.ok&&committed.result.value.kind==='committed');assert.equal(committed.deliveryFailures.length,1);assert.equal(h.repository.counts().pending,1);assert.equal(h.repository.metrics.commits,1);
 }finally{await h.close();}
});
test('unknown commit and pending notification recover after closing and reopening the database',async()=>{
 const h=await setup({notify:async()=>{throw Error('offline');}});h.repository.faults.afterCommit=true;
 try{const r=await h.root.execute(creation,createInput());assert(r.result.ok&&r.result.value.kind==='replayed');assert.equal(h.repository.metrics.commits,1);}finally{await h.close();}
 const restarted=await setup({filename:h.filename});try{
  const r=await restarted.root.execute(creation,createInput());assert(r.result.ok&&r.result.value.kind==='replayed');assert.equal(r.attempt,null);assert.equal(restarted.repository.metrics.saveAttempts,0);assert.equal(restarted.delivered.length,1);assert.equal(restarted.repository.counts().pending,0);
 }finally{await restarted.close();}
});
test('ack failure may redeliver the same event ID; destination must deduplicate',async()=>{
 const ids=new Set<string>();let calls=0;const h=await setup({notify:async event=>{calls++;ids.add(event.id);}});try{
  h.repository.faults.ack=true;const r=await h.root.execute(creation,createInput());assert(r.result.ok);assert.equal(r.deliveryFailures.length,1);
  h.repository.faults.ack=false;await h.root.execute(creation,createInput());assert.equal(calls,2);assert.equal(ids.size,1);assert.equal(h.repository.metrics.commits,1);
 }finally{await h.close();}
});
test('same root concurrent inputs and separate actor/repository roots never mix',async()=>{
 const a=await setup(),b=await setup({name:'bob'});try{
  const rs=await Promise.all([a.root.execute(creation,createInput('a')),a.root.execute(creation,createInput('a2')),b.root.execute(creation,createInput('b'))]);assert(rs.every(r=>r.result.ok));assert(a.delivered.every(e=>e.booking.owner==='alice'));assert.deepEqual([...new Set(a.delivered.map(e=>e.booking.id))].sort(),['a','a2']);assert.deepEqual(b.delivered.map(e=>e.booking.owner),['bob']);assert.equal(a.repository.read(createInput('b').id),null);assert.equal(b.repository.read(createInput('a').id),null);
  const shared=await startService({...a.props,actor:actor('bob')});try{const denied=await shared.execute(cancellation,cancelInput('a'));assert.deepEqual(denied.result,{ok:false,error:'Forbidden'});}finally{await shared.unmountAsync();}
 }finally{await Promise.all([a.close(),b.close()]);}
});
test('unexpected loader exceptions reject, rather than becoming business Result',async()=>{
 const repository=new SqliteBookings(':memory:');try{const command=createBookingUseCase({...repository,load:async()=>{throw Error('UnexpectedDefect');},lookup:repository.lookup.bind(repository),save:repository.save.bind(repository),deliver:repository.deliver.bind(repository)},actor(),{cancellationHours:24},()=>now);await assert.rejects(command.runDetailed(createInput()),/UnexpectedDefect/);}finally{repository.close();}
});

test('real HTTP parses unknown bodies, authenticates outside the body and dispatches all three operations',async()=>{
 const {createBookingServer}=await import('./http.js');const h=await setup();
 const api=createBookingServer(h.props,async request=>request.headers.authorization==='Bearer test-alice'?'alice':request.headers.authorization==='Bearer test-bob'?'bob':null);
 await new Promise<void>(resolve=>api.server.listen(0,'127.0.0.1',resolve));const address=api.server.address();assert(address&&typeof address!=='string');const url='http://127.0.0.1:'+address.port+'/bookings';
 const post=(body:unknown,token='test-alice')=>fetch(url,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
 try{
  assert.equal((await post(createInput(),'invalid')).status,401);assert.equal((await post({})).status,400);assert.equal(h.repository.metrics.commits,0);
  assert.equal((await post({...createInput(),actor:'mallory'})).status,200);assert.equal(h.repository.read(createInput().id)?.owner,'alice');
  assert.equal((await post(changeInput(),'test-bob')).status,403);assert.equal((await post(changeInput())).status,200);assert.equal((await post(cancelInput('one','http-cancel',2))).status,200);
  assert.equal(h.repository.read(createInput().id)?.kind,'cancelled');assert.equal(h.repository.metrics.commits,3);
 }finally{await api.close();await h.close();}
});
