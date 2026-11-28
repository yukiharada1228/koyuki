import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
const root=resolve(import.meta.dirname,'..');
const flag=name=>process.argv.find(arg=>arg.startsWith(name+'='))?.slice(name.length+1);
const baseline=flag('--baseline')?resolve(root,flag('--baseline')):join(root,readFileSync(join(root,'artifacts/effect-unification-baseline-path.txt'),'utf8').trim(),'extracted');
const output=resolve(root,flag('--output')??'docs/effect-unification-measurements.json');
assert(!existsSync(output), 'Measurement records are immutable. Choose a new --output=path.');
const temp=mkdtempSync(join(tmpdir(),'koyuki-unified-measure-'));
const source=`
import {createShippingApp as oldApp,shipment as oldOperation} from '${baseline}/src/shipping/application.tsx';
import {MemoryShipping as OldStorage} from '${baseline}/src/shipping/memory.ts';
import {createShippingApp as newApp,shipment as newOperation} from '${root}/src/shipping/application.tsx';
import {MemoryShipping as NewStorage} from '${root}/src/shipping/memory.ts';
import os from 'node:os';
const cases={before:[oldApp,oldOperation,OldStorage],unified:[newApp,newOperation,NewStorage]};
const samples=30,repetitions=100,warmup=100,rows=[];
const actor={id:'dispatcher',canShip:true},request={requestId:'ship',input:{orderId:'one',country:'JP',weightGrams:1000}};
for(let sample=0;sample<samples;sample++)for(const label of sample%2?['unified','before']:['before','unified']){
 const [create,operation,Storage]=cases[label];let elapsed=0;const r=new Storage();r.record=false;
 for(let n=0;n<repetitions;n++){let start=performance.now();create(r,actor);elapsed+=performance.now()-start;}
 rows.push({sample,label,metric:'construct_us',value:elapsed*1000/repetitions});
 for(const scenario of ['success','failure','replay']){
  const storage=new Storage();storage.record=false;const app=create(storage,actor);
  const reset=()=>{storage.orders.set('one',{id:'one',version:1,status:'open',totalYen:10000});storage.receipts.clear();storage.outbox.length=0;storage.fee=scenario==='failure'?20000:500;};
  reset();if(scenario==='replay')await app.execute(operation,request);
  let start=performance.now();let result=await app.execute(operation,request);let first=performance.now()-start;
  if(result.ok!==(scenario!=='failure'))throw Error('InvalidBenchmarkResult');
  rows.push({sample,label,metric:scenario+'_first_us',value:first*1000});
  for(let n=0;n<warmup;n++){if(scenario!=='replay')reset();await app.execute(operation,request);}
  elapsed=0;for(let n=0;n<repetitions;n++){if(scenario!=='replay')reset();start=performance.now();result=await app.execute(operation,request);elapsed+=performance.now()-start;if(result.ok!==(scenario!=='failure'))throw Error('InvalidBenchmarkResult');}
  rows.push({sample,label,metric:scenario+'_warm_us',value:elapsed*1000/repetitions});
 }
}
const summaries={};for(const label of Object.keys(cases)){summaries[label]={};for(const metric of new Set(rows.map(r=>r.metric))){const values=rows.filter(r=>r.label===label&&r.metric===metric).map(r=>r.value).sort((a,b)=>a-b);summaries[label][metric]={min:values[0],median:(values[14]+values[15])/2,p95:values[28],max:values[29]};}}
console.log(JSON.stringify({environment:{node:process.version,cpu:os.cpus()[0]?.model,platform:process.platform,arch:process.arch},conditions:{samples,repetitions,warmup,units:'microseconds',storage:'MemoryShipping; no DB/network; record=false',timing:'construction/execute only; reset, module/process startup excluded; first means fresh Application; replay primed; alternating case order each sample'},summaries,rows}));`;
await build({stdin:{contents:source,sourcefile:'measure.ts',resolveDir:root},platform:'node',bundle:true,format:'esm',outfile:join(temp,'benchmark.mjs')});
const runs=[];for(let i=0;i<3;i++){const r=spawnSync(process.execPath,[join(temp,'benchmark.mjs')],{encoding:'utf8',maxBuffer:16*1024*1024});assert.equal(r.status,0,r.stderr);runs.push(JSON.parse(r.stdout));}
const bundles={};for(const [label,base] of [['before',baseline],['unified',root]]){
 const source=`import {createShippingApp,shipment} from '${base}/src/shipping/application.tsx';import{MemoryShipping}from'${base}/src/shipping/memory.ts';export{shipment};export const make=()=>createShippingApp(new MemoryShipping(),{id:'dispatcher',canShip:true});`;
 const r=await build({stdin:{contents:source,sourcefile:'browser.ts',resolveDir:root},platform:'browser',bundle:true,format:'esm',minify:true,write:false,metafile:true});assert.equal(Object.values(r.metafile.outputs).flatMap(x=>x.imports).length,0);
 const bytes=r.outputFiles[0].contents;bundles[label]={bytes:bytes.length,gzipBytes:gzipSync(bytes).length,inputs:Object.keys(r.metafile.inputs).length};
}
const report={date:new Date().toISOString(),baseline,scope:'Local sources; recorded baseline path versus current sole Effect runtime. DB/network and module startup excluded. Existing measurement records preserved.',runs,bundles};
writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({temp,summaries:runs.map(r=>r.summaries),bundles},null,2));
