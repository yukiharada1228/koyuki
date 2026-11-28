
import { ok } from 'koyuki';
import { h, Operation, createApplication, defineOperation } from 'koyuki/experimental';
import { createShippingApp, shipment } from './fixtures/shipping/application.js';
import { MemoryShipping } from './fixtures/shipping/memory.js';
function check(value: unknown, message: string): asserts value { if(!value) throw new Error(message); }
export default { async fetch(): Promise<Response> {
 const checks = [];
 for (const label of ['default','scoped']) {
  const repository = new MemoryShipping(); repository.orders.set('one',{id:'one',version:1,status:'open',totalYen:10000});
  const actor = {id:'dispatcher',canShip:true};
  const app = createShippingApp(repository,actor,label==='scoped'?{}:undefined);
  const request = {requestId:'worker',input:{orderId:'one',country:'US',weightGrams:1000}};
  const result = await app.executeDetailed(shipment,request,{input:(_,step)=>step,result:result=>result.ok});
  check(result.result.ok && result.result.value.kind==='committed','CommitFailed');
  check(result.attempt?.trace?.some(row=>row.step==='accept-shipping-quote'),'InternalTraceMissing');
  check(result.observations.some(row=>row.step==='resource:fetch-shipping-quote'),'CaptureMissing');
  const replay = await app.execute(shipment,request);
  check(replay.ok && replay.value.kind==='replayed','ReplayFailed');check(repository.outbox.length===1,'DuplicatePublication');
  const deniedRepository = new MemoryShipping();
  await createShippingApp(deniedRepository,{id:'denied',canShip:false},label==='scoped'?{}:undefined).execute(shipment,request).then(()=>{throw new Error('GuardMissing');},error=>check(error.name==='ExecutionDenied','WrongDenial'));
  check(deniedRepository.calls.length===0,'DeniedIO');
  checks.push({configuration:label,commit:true,replay:true,trace:true,capture:true,guard:true});
 }
 let entered!:()=>void, resume!:()=>void, released=0;
 const started=new Promise<void>(r=>entered=r), pending=new Promise<void>(r=>resume=r), saves:string[]=[];
 const operation=defineOperation('workers.cancel',()=>({
  load:async(input:string)=>{if(input==='A'){entered();await pending;}return ok(input);},
  execute:(value:string)=>ok(value),save:async(value:string)=>{saves.push(value);return ok(value);}
 }));
 const app=createApplication(h(Operation,{operation}),{scope:{acquire:async()=>()=>{released++;}}});
 const controller=new AbortController();
 const a=app.execute(operation,'A',{signal:controller.signal}).then(()=>{throw new Error('CancellationMissing');},error=>check(error.name==='ExecutionAborted'&&!error.commitMayHaveCompleted,'WrongCancellation'));
 await started;const b=await app.execute(operation,'B');controller.abort();await a;resume();
 check(b.ok&&b.value==='B'&&saves.join(',')==='B'&&released===2,'ScopeOrIsolationFailed');
 check(!('process' in globalThis)&&!('Buffer' in globalThis),'NodeGlobalsUnexpected');
 return Response.json({checks,cancellation:true,scopeReleased:released,nodeCompatibility:false});
} };
