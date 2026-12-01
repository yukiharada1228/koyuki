import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BookingService,creation,cancellation,startService} from './app.js';
import {actor,now,createInput,cancelInput,setup} from './test-support.js';

test('render performs no business IO and the exact deadline is allowed',async()=>{
 const h=await setup({hours:24});
 try{
  assert.deepEqual(h.repository.metrics,{loads:0,lookups:0,saveAttempts:0,commits:0,rollbacks:0});
  await h.root.renderAsync(<BookingService {...h.props} cancellationHours={24}/>);
  assert.equal(h.repository.metrics.loads,0);assert.equal(h.repository.metrics.lookups,0);
  await h.root.execute(creation,{...createInput('boundary'),startsAt:now+24*3600000});
  const allowed=await h.root.execute(cancellation,cancelInput('boundary','boundary-cancel'));
  assert(allowed.result.ok);
  await h.root.execute(creation,{...createInput('inside'),startsAt:now+24*3600000-1});
  const before=h.repository.metrics.saveAttempts;
  const denied=await h.root.execute(cancellation,cancelInput('inside','inside-cancel'));
  assert.deepEqual(denied.result,{ok:false,error:'TooLate'});
  assert.equal(h.repository.metrics.saveAttempts,before);
 }finally{await h.close();}
});

test('tightening props does not re-evaluate a completed receipt or save twice',async()=>{
 const h=await setup({hours:24});
 try{
  await h.root.execute(creation,createInput());
  const input=cancelInput();const first=await h.root.execute(cancellation,input);assert(first.result.ok);
  const before={...h.repository.metrics};const notifications=h.delivered.length;
  await h.root.renderAsync(<BookingService {...h.props} cancellationHours={100}/>);
  const replay=await h.root.execute(cancellation,input);
  assert(replay.result.ok&&replay.result.value.kind==='replayed');assert.equal(replay.attempt,null);
  assert.equal(h.repository.metrics.loads,before.loads);assert.equal(h.repository.metrics.saveAttempts,before.saveAttempts);
  assert.equal(h.delivered.length,notifications);
 }finally{await h.close();}
});

test('concurrent roots retain different actors, stores and cancellation policies',async()=>{
 const a=await setup({hours:73}),b=await setup({hours:24,name:'bob'});
 try{
  await Promise.all([a.root.execute(creation,createInput()),b.root.execute(creation,createInput())]);
  const [denied,allowed]=await Promise.all([a.root.execute(cancellation,cancelInput()),b.root.execute(cancellation,cancelInput())]);
  assert.deepEqual(denied.result,{ok:false,error:'TooLate'});assert(allowed.result.ok);
  assert.equal(a.repository.read(createInput().id)?.kind,'booked');assert.equal(b.repository.read(createInput().id)?.kind,'cancelled');
  assert(a.delivered.every(e=>e.booking.owner==='alice'));assert(b.delivered.every(e=>e.booking.owner==='bob'));
 }finally{await Promise.all([a.close(),b.close()]);}
});

test('committed prop updates replace actor, repository and clock in the next handler',async()=>{
 const a=await setup(),b=await setup({name:'bob'});
 try{
  await a.root.renderAsync(<BookingService {...b.props} actor={actor('bob')} clock={()=>now+1000000} cancellationHours={24}/>);
  const late=await a.root.execute(creation,{...createInput('late'),startsAt:now+500000});
  assert.deepEqual(late.result,{ok:false,error:'InvalidSchedule'});
  const created=await a.root.execute(creation,createInput('new'));
  assert(created.result.ok);assert.equal(created.result.value.value.owner,'bob');
  assert.equal(a.repository.metrics.saveAttempts,0);assert.equal(b.repository.metrics.commits,1);
  assert.equal(a.delivered.length,0);assert.equal(b.delivered.length,1);
 }finally{await Promise.all([a.close(),b.close()]);}
});
