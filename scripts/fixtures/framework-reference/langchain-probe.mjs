import assert from 'node:assert/strict';
import test from 'node:test';
import { RunnableLambda, RunnableMap } from '@langchain/core/runnables';
const gate=()=>{let release;const promise=new Promise(resolve=>{release=resolve;});return {promise,release};};

test('pipe treats a Result-shaped failure as ordinary data and invokes the next step',async()=>{
 let calls=0;
 const validation=RunnableLambda.from(()=>({ok:false,error:'Forbidden'}));
 const save=RunnableLambda.from(result=>{calls++;return result;});
 assert.deepEqual(await validation.pipe(save).invoke({}),{ok:false,error:'Forbidden'});assert.equal(calls,1);
});
test('thrown defects stop pipe; there is no typed Result channel on Runnable',async()=>{
 let calls=0;
 const chain=RunnableLambda.from(()=>{throw Error('defect');}).pipe(RunnableLambda.from(()=>{calls++;}));
 await assert.rejects(chain.invoke({}),/defect/);assert.equal(calls,0);
});
test('withConfig creates a wrapper; per-call labels override defaults without mixing concurrent inputs',async()=>{
 const release=gate();let count=0;const started=gate();
 const base=RunnableLambda.from(async(input,config)=>{if(++count===2)started.release();await release.promise;return {input,label:config.configurable.label,tags:config.tags};});
 const bound=base.withConfig({configurable:{label:'default'},tags:['shared']});
 const a=bound.invoke('A',{configurable:{label:'a'},tags:['request-a']});
 const b=bound.invoke('B',{configurable:{label:'b'},tags:['request-b']});
 await started.promise;release.release();
 assert.deepEqual((await a).input,'A');assert.equal((await a).label,'a');assert.equal((await b).label,'b');
 assert.notEqual(bound,base);
});
test('getGraph describes explicit composition without executing it',async()=>{
 let calls=0;const node=RunnableLambda.from(n=>{calls++;return n+1;});
 const graph=node.pipe(node).getGraph().toJSON();
 assert.equal(calls,0);assert.ok(graph.nodes.length>=4);assert.ok(graph.edges.length>=3);
});
test('streamEvents performs one execution, exposes intermediate events and carries input data',async()=>{
 let writes=0;
 const load=RunnableLambda.from(value=>value).withConfig({runName:'load'});
 const save=RunnableLambda.from(value=>{writes++;return value;}).withConfig({runName:'save'});
 const events=[];for await(const event of load.pipe(save).streamEvents({fictionalValue:'not-a-real-secret'},{version:'v2'}))events.push(event);
 assert.equal(writes,1);assert.ok(events.some(e=>e.name==='load'&&e.event==='on_chain_start'));
 assert.ok(events.some(e=>e.name==='save'&&e.event==='on_chain_end'));
 assert.ok(new Set(events.map(e=>e.run_id)).size>=3);
 assert.ok(events.some(e=>JSON.stringify(e.data).includes('not-a-real-secret')));
});
test('aborting the caller does not roll back non-cooperative in-flight IO',async()=>{
 const started=gate(),finish=gate(),completed=gate();let committed=0;
 const writer=RunnableLambda.from(async()=>{started.release();await finish.promise;committed++;completed.release();return 'saved';});
 const controller=new AbortController();const pending=writer.invoke({}, {signal:controller.signal});
 await started.promise;controller.abort();await assert.rejects(pending);assert.equal(committed,0);
 finish.release();await completed.promise;assert.equal(committed,1);
});
test('retrying a whole sequence repeats a completed side effect after a downstream defect',async()=>{
 let writes=0,notifications=0;
 const save=RunnableLambda.from(value=>{writes++;return value;});
 const notify=RunnableLambda.from(value=>{if(++notifications===1)throw Error('temporary-notification-failure');return value;});
 const result=await save.pipe(notify).withRetry({stopAfterAttempt:2}).invoke('approved');
 assert.equal(result,'approved');assert.equal(writes,2);assert.equal(notifications,2);
});
test('reusing one Runnable twice in a map is not automatic acquisition deduplication',async()=>{
 let calls=0;const loader=RunnableLambda.from(value=>{calls++;return value;});
 assert.deepEqual(await RunnableMap.from({left:loader,right:loader}).invoke(1),{left:1,right:1});assert.equal(calls,2);
});
test('map invoke does not serialize sibling invokes merely because maxConcurrency is one',async()=>{
 let active=0,peak=0;const both=gate(),release=gate();
 const loader=RunnableLambda.from(async value=>{active++;peak=Math.max(peak,active);if(active===2)both.release();await release.promise;active--;return value;});
 const pending=RunnableMap.from({left:loader,right:loader}).invoke(1,{maxConcurrency:1});
 await both.promise;release.release();await pending;assert.equal(peak,2);
});
test('invoke followed by streamEvents starts two executions rather than observing the first',async()=>{
 let writes=0;const runnable=RunnableLambda.from(value=>{writes++;return value;});
 await runnable.invoke(1);for await(const event of runnable.streamEvents(1,{version:'v2'})){void event;}
 assert.equal(writes,2);
});
