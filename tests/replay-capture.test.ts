import {test} from 'node:test';
import assert from 'node:assert/strict';
import {workflow,process,withReplay,ok,err,type Result,type WorkflowCapture,type Receipt} from '../packages/koyuki/src/index.js';
const capture:WorkflowCapture<number|null,string>={includeNested:true,input:value=>typeof value==='number'?value:null,result:value=>value.ok?'ok':String(value.error)};

test('nested capture is opt-in, visits each inner rule once and never evaluates twice',async()=>{
 let decisions=0,saves=0,inputs=0,results=0;
 const inner=workflow('inner',(n:number)=>{decisions++;return ok(n+1);});
 const command=process<number>().effect('decision',process<number>().through(inner)).effect('save',async n=>{saves++;return ok(n);});
 const legacy=await command.runDetailed(1,{input:()=>null,result:()=>null});assert.deepEqual(legacy.observations.map(o=>o.step),['decision','save']);
 decisions=0;saves=0;
 const r=await command.runDetailed(1,{includeNested:true,input:(value,step)=>{inputs++;return {step,value:typeof value==='number'?value:null};},result:(result,step)=>{results++;return {step,ok:result.ok};}});
 assert.deepEqual(r.result,ok(2));assert.equal(decisions,1);assert.equal(saves,1);
 assert.equal(inputs,3);assert.equal(results,3);assert.deepEqual(r.observations.map(o=>o.step),['inner','decision','save']);
 const selected:number|null|undefined=r.observations[0]?.input.value;assert.equal(selected,1);
});
test('replay capture distinguishes cached lookup from an actual command attempt',async()=>{
 let value:number|undefined,saves=0;
 const command=process<number>().effect('decision',process<number>().through(workflow('inner',(n:number)=>ok(n+1))))
  .effect('save',async n=>{saves++;value=n;return ok({kind:'committed' as const,value:n});});
 const replay=withReplay(command,{lookup:():Result<Receipt<number>,never>=>ok(value===undefined?{kind:'missing'}:{kind:'found',value}),resolveAfter:()=>false});
 const first=await replay.runDetailed(1,capture);assert(first.result.ok);assert(first.attempt);assert(first.observations.some(o=>o.step==='inner'));assert.equal(saves,1);
 const cached=await replay.runDetailed(1,capture);assert(cached.result.ok&&cached.result.value.kind==='replayed');assert.equal(cached.attempt,null);assert.equal(saves,1);
 assert.deepEqual(cached.observations.map(o=>o.step),['replay.snapshot','replay.lookup:before']);assert.deepEqual(cached.observationErrors,[]);
 const inferred:number|null|undefined=cached.observations[0]?.input;assert.equal(inferred,1);
 const legacy=await replay.runDetailed(1);assert(!('observations'in legacy));
 if(false){
  // @ts-expect-error selectors cannot change the typed command input
  replay.runDetailed('wrong',capture);
  // @ts-expect-error result selector output is string, not number
  const wrong:number=first.observations[0]!.result;void wrong;
 }
});
test('a failed attempted write recovered from receipt retains actual error trace and selected values',async()=>{
 let value:number|undefined,attempts=0;
 const command=process<number>().effect('decide',process<number>().through(workflow('rule',(n:number)=>ok(n))))
  .effect('save',async(n:number):Promise<Result<{kind:'committed';value:number},'UnknownCommit'>>=>{attempts++;value=n;return err('UnknownCommit');});
 const replay=withReplay(command,{lookup:():Result<Receipt<number>,never>=>ok(value===undefined?{kind:'missing'}:{kind:'found',value}),resolveAfter:()=>true});
 const report=await replay.runDetailed(1,capture);assert(report.result.ok&&report.result.value.kind==='replayed');assert.deepEqual(report.attempt?.result,err('UnknownCommit'));
 assert(report.attempt?.trace?.some(t=>t.step==='save'&&t.status==='error'));assert(report.observations.some(o=>o.step==='save'&&o.result==='UnknownCommit'));assert.equal(attempts,1);
});
test('business failure stops save, while a defect rejects unchanged even with a failed capture',async()=>{
 let saves=0;
 const rejected=process<number>().effect('check',process<number>().through(workflow('deny',(_:number)=>err('Denied' as const))))
  .effect('save',async()=>{saves++;return ok({kind:'committed' as const,value:1});});
 const r=await withReplay(rejected,{lookup:()=>ok({kind:'missing' as const}),resolveAfter:()=>false}).runDetailed(1,capture);
 assert.deepEqual(r.result,err('Denied'));assert(r.observations.some(o=>o.step==='deny'&&o.result==='Denied'));assert.equal(saves,0);
 const defect=new Error('defect');const broken=process<number>().effect('broken',async():Promise<Result<{kind:'committed';value:number},never>>=>{throw defect;});
 await assert.rejects(withReplay(broken,{lookup:()=>ok({kind:'missing' as const}),resolveAfter:()=>false}).runDetailed(1,{includeNested:true,input:()=>{throw Error('capture');},result:()=>null}),error=>error===defect);
});
test('concurrent replay selections keep their input and completion order isolated',async()=>{
 let release:()=>void=()=>{};const gate=new Promise<void>(resolve=>{release=resolve;});
 const command=process<number>().effect('io',async n=>{if(n===1)await gate;return ok(n);})
  .effect('decision',process<number>().through(workflow('inner',(n:number)=>ok(n*10))))
  .effect('save',async n=>ok({kind:'committed' as const,value:n}));
 const replay=withReplay(command,{lookup:()=>ok({kind:'missing' as const}),resolveAfter:()=>false});
 const first=replay.runDetailed(1,capture);const second=await replay.runDetailed(2,capture);release();const completed=await first;
 assert.deepEqual(second.result,ok({kind:'committed',value:20}));assert.deepEqual(completed.result,ok({kind:'committed',value:10}));
 assert.equal(second.observations.find(o=>o.step==='inner')?.input,2);assert.equal(completed.observations.find(o=>o.step==='inner')?.input,1);
});
test('capture throws and accidental async selections report errors without altering a commit',async()=>{
 let saves=0;const command=process<number>().effect('nested',process<number>().through(workflow('inner',(n:number)=>ok(n))))
  .effect('save',async n=>{saves++;return ok({kind:'committed' as const,value:n});});
 const replay=withReplay(command,{lookup:()=>ok({kind:'missing' as const}),resolveAfter:()=>false});
 for(const select of [()=>{throw Error('selection');},()=>Promise.reject(Error('async selection'))]){
  const r=await replay.runDetailed(1,{includeNested:true,input:select,result:()=>null});assert(r.result.ok);assert(r.observationErrors.some(e=>e.step==='inner'&&e.phase==='input'));
 }
 const badResult=await replay.runDetailed(1,{includeNested:true,input:()=>null,result:()=>Promise.reject(Error('async result'))});assert(badResult.result.ok);assert(badResult.observationErrors.some(e=>e.step==='save'&&e.phase==='result'));assert.equal(saves,3);
});

test('nested Action load and mutation forward the same capture without repeated IO',async()=>{
 const {defineAction}=await import('../packages/koyuki/src/index.js');let loads=0,saves=0;
 const loader=process<number>().effect('load-inner',async n=>{loads++;return ok(n);});
 const mutation=process<number>().through(workflow('action-rule',(n:number)=>ok(n+1))).effect('persist',async n=>{saves++;return ok(n);});
 const action=defineAction({loadName:'load',load:loader,mutation});
 const outer=process<number>().effect('action',action);
 const report=await outer.runDetailed(1,capture);
 assert.deepEqual(report.result,ok(2));assert.equal(loads,1);assert.equal(saves,1);
 for(const step of ['load-inner','action-rule','persist'])assert.equal(report.observations.filter(o=>o.step===step).length,1);
});

test('Effect scope interruption releases resources and late IO cannot publish a completed stage',async()=>{
 const Effect=await import('effect/Effect');const Exit=await import('effect/Exit');
 const {observeProgram}=await import('../packages/koyuki/src/effect-runtime.js');
 const controller=new AbortController();let release:()=>void=()=>{};let started:()=>void=()=>{};
 const gate=new Promise<number>(resolve=>{release=()=>resolve(1);});const ready=new Promise<void>(resolve=>{started=resolve;});
 let freed=0;const events:string[]=[];
 const observer=Object.assign((_step:string,_input:unknown)=>Object.assign(()=>{events.push('complete');},{aborted:()=>{events.push('aborted');}}),{live:true as const});
 const program=Effect.scoped(Effect.acquireRelease(Effect.sync(()=>{started();return 1;}),()=>Effect.sync(()=>{freed++;})).pipe(Effect.flatMap(()=>observeProgram('pending',1,Effect.promise(()=>gate),observer,{trace:[]}))));
 const pending=Effect.runPromiseExit(program,{signal:controller.signal});await ready;controller.abort();
 const exit=await pending;assert(Exit.isFailure(exit));assert.equal(freed,1);assert.deepEqual(events,['aborted']);
 release();await new Promise(resolve=>setTimeout(resolve,0));assert.deepEqual(events,['aborted']);
});
test('Effect scope cleanup defects remain failures instead of successful business values',async()=>{
 const Effect=await import('effect/Effect');const Exit=await import('effect/Exit');const Cause=await import('effect/Cause');
 const defect=Error('cleanup');
 const program=Effect.scoped(Effect.acquireRelease(Effect.succeed(1),()=>Effect.die(defect)));
 const exit=await Effect.runPromiseExit(program);assert(Exit.isFailure(exit));if(Exit.isFailure(exit))assert.equal(Cause.squash(exit.cause),defect);
});

test('replay overload keeps legacy ReturnType and Parameters while captured calls infer projections',async()=>{
 type Equal<A,B>=(<T>()=>T extends A?1:2) extends (<T>()=>T extends B?1:2)?true:false;
 type Assert<T extends true>=T;
 const replay=withReplay(process<number>().effect('save',async(n:number):Promise<Result<{kind:'committed';value:string},'Storage'>>=>ok({kind:'committed',value:String(n)})),{
  lookup:(_:number):Result<Receipt<string>,'Lookup'>=>ok({kind:'missing'}),resolveAfter:()=>false,
 });
 const legacy=await replay.runDetailed(1);
 type Legacy=Assert<Equal<Awaited<ReturnType<typeof replay.runDetailed>>,typeof legacy>>;
 type Args=Assert<Equal<Parameters<typeof replay.runDetailed>,[input:number]>>;
 const selected=await replay.runDetailed(1,{includeNested:true,input:()=>({label:1}),result:()=>true});
 type InputProjection=Assert<Equal<typeof selected.observations[number]['input'],{label:number}>>;
 type ResultProjection=Assert<Equal<typeof selected.observations[number]['result'],boolean>>;
 const proofs:readonly [Legacy,Args,InputProjection,ResultProjection]=[true,true,true,true];assert.equal(proofs.length,4);
 if(false){
  // @ts-expect-error legacy ReturnType intentionally excludes capture fields
  legacy.observations;
  // @ts-expect-error business success type remains string
  const wrong:Result<{kind:'committed'|'replayed';value:number},unknown>=selected.result;void wrong;
 }
});

test('a throwing nested-capture option getter cannot prevent a committed operation',async()=>{
 let saves=0;
 const replay=withReplay(process<number>().effect('save',async n=>{saves++;return ok({kind:'committed' as const,value:n});}),{
  lookup:()=>ok({kind:'missing' as const}),resolveAfter:()=>false,
 });
 const capture:WorkflowCapture<null,null>={get includeNested():true{throw Error('option getter');},input:()=>null,result:()=>null};
 const report=await replay.runDetailed(1,capture);
 assert.deepEqual(report.result,ok({kind:'committed',value:1}));assert.equal(saves,1);
 assert(report.observationErrors.some(e=>e.step==='capture.configuration'&&e.phase==='input'));
});
