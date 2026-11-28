import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
const baselinePointer=join(root,'artifacts/effect-unification-baseline-path.txt');
const baseline=existsSync(baselinePointer)?resolve(root,readFileSync(baselinePointer,'utf8').trim(),'extracted'):null;
const target=join(root,'docs/effect-unification-inventory.json');
const collect=(base,dir)=>existsSync(join(base,dir))?readdirSync(join(base,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?collect(base,join(dir,e.name)):/\.(ts|tsx|json|md)$/.test(e.name)?[join(dir,e.name)]:[]):[];
const digest=path=>existsSync(path)?createHash('sha256').update(readFileSync(path)).digest('hex'):null;
const forbidden=['effectEngine','OperationEngine','observeEvaluation','engine-host','engine-contract','publicationScopes'];
for(const path of collect(root,'src/framework')){const source=readFileSync(join(root,path),'utf8');for(const name of forbidden)assert(!source.includes(name),`${path} retains ${name}`);}
if(process.argv.includes('--check')&&!baseline){
  const recorded=JSON.parse(readFileSync(target,'utf8'));
  for(const entry of recorded.files)assert.equal(digest(join(root,entry.path)),entry.sha256,`${entry.path}: regenerate inventory after source changes`);
  assert.deepEqual(collect(root,'src/framework').sort(),recorded.files.filter(f=>f.path.startsWith('src/framework/')&&f.kind!=='deleted').map(f=>f.path).sort());
  console.log('Current source hashes and retired-reference checks passed; ignored migration archive is not required by CI.');
  process.exit(0);
}
assert(baseline,'Generation requires the preserved migration baseline; --check can validate the recorded source hashes without it.');
const paths=new Set([...collect(baseline,'src/framework'),...collect(root,'src/framework'),...collect(baseline,'adapters/effect/src'),...collect(root,'adapters/effect/src')]);
const lines=path=>existsSync(path)?readFileSync(path,'utf8').trimEnd().split('\n').length:0;
const files=[...paths].sort().map(path=>{
 const before=join(baseline,path),after=join(root,path),old=existsSync(before),current=existsSync(after);
 let added=0,removed=0;
 if(old&&current){const d=spawnSync('git',['diff','--no-index','--numstat','--',before,after],{encoding:'utf8'});assert([0,1].includes(d.status),d.stderr);if(d.stdout){const parts=d.stdout.trim().split(/\s+/);added=Number(parts[0]);removed=Number(parts[1]);}}
 else {added=lines(after);removed=lines(before);}
 return {path,sha256:digest(after),beforeLines:lines(before),afterLines:lines(after),added,removed,kind:!old?'added':!current?'deleted':added||removed?'modified':'unchanged'};
});
const report={scope:'Physical diff vs preserved dirty working tree, not HEAD. Counts include moved/replaced code and cannot be described as net semantic runtime deletions.',files,totals:files.reduce((sum,f)=>({added:sum.added+f.added,removed:sum.removed+f.removed}),{added:0,removed:0}),deletedPaths:files.filter(f=>f.kind==='deleted').map(f=>f.path),moves:[{from:'src/framework/engine-host.ts',to:'src/framework/compile-operation.ts',meaning:'Declaration interpretation retained and changed; not all old host lines are deleted runtime.'},{from:'src/framework/engine-contract.ts',to:'src/framework/operation-contract.ts',meaning:'Internal phase contract changed to Effects; retained meaning, not pure deletion.'},{from:'adapters/effect/src/index.ts',to:'src/framework/operation-runtime.ts',meaning:'Effect orchestration integrated into core. Adapter deletion includes relocated policy; not entirely eliminated code.'}],removedAlgorithms:['Promise recursion in Process','Promise tail in Program','Promise memoization/resolution in Resource','custom concurrent worker pool','retry timer and attempt loop','default-vs-Effect engine dispatch','instrumentation WeakMap and Workflow private evaluation Symbol','publication WeakMap','duplicate receipt orchestration'],retained:['JSX and synchronous Hook scope','checked heterogeneous graph erasure','business snapshots, identifiers, receipt/outbox/transaction policies','trace/capture and diagnostic callback bridge'],forbiddenReferencesChecked:forbidden};
const text=JSON.stringify(report,null,2)+'\n';if(process.argv.includes('--check'))assert.equal(readFileSync(target,'utf8'),text,'Run npm run measure:effect:engine');else writeFileSync(target,text);console.log(JSON.stringify({totals:report.totals,deletedPaths:report.deletedPaths,target}));
