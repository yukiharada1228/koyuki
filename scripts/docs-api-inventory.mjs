import { parse } from '@babel/parser';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, basename, resolve } from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
const routes={
 'result':'/reference/workflow','workflow':'/reference/workflow','validation':'/reference/workflow',
 'composition':'/reference/composition','authoring':'/reference/operation','operation-runtime':'/reference/operation','execution-control':'/reference/contracts','execution':'/reference/contracts',
 'wiring':'/reference/operation','authoring-view':'/reference/views',
 'action':'/reference/pipelines','command':'/reference/pipelines','process':'/reference/pipelines','model':'/reference/pipelines','use-case':'/reference/pipelines','use-case-group':'/reference/pipelines','business':'/reference/pipelines','collection-effects':'/reference/pipelines',
 'program':'/reference/state','application':'/reference/state',
 'replay':'/reference/contracts','observation':'/reference/contracts','transaction':'/reference/contracts','audit':'/reference/contracts','retry':'/reference/contracts',
 'structure':'/reference/tooling','schema':'/reference/tooling','testing':'/reference/tooling','testing-sequences':'/reference/tooling',
 'jsx-runtime':'/reference/composition','jsx-dev-runtime':'/reference/composition',
};
function exportsOf(file,seen=new Set()){
 if(seen.has(file))throw Error(`Circular export ${file}`);seen=new Set([...seen,file]);
 const text=readFileSync(file,'utf8');const ast=parse(text,{sourceType:'module',plugins:['typescript']});const result=new Map();
 const declarations=new Map();
 for(const n of ast.program.body){const d=n.type==='ExportNamedDeclaration'?n.declaration:n;if(d?.id?.name)declarations.set(d.id.name,d);if(d?.type==='VariableDeclaration')for(const v of d.declarations)if(v.id.type==='Identifier')declarations.set(v.id.name,d);}
 const add=(name,node)=>{const old=result.get(name);result.set(name,{name,module:basename(file,'.d.ts'),declarations:[...(old?.declarations||[]),text.slice(node.start,node.end)]});};
 for(const n of ast.program.body){
  if(n.type==='ExportAllDeclaration'){for(const [k,v]of exportsOf(resolve(dirname(file),n.source.value.replace(/\.js$/,'.d.ts')),seen))result.set(k,v);}
  if(n.type!=='ExportNamedDeclaration')continue;
  if(n.declaration){const d=n.declaration;if(d.id?.name)add(d.id.name,d);if(d.type==='VariableDeclaration')for(const v of d.declarations){assert.equal(v.id.type,'Identifier');add(v.id.name,d);}}
  for(const s of n.specifiers){const name=s.exported.name||s.exported.value;if(n.source){const dep=exportsOf(resolve(dirname(file),n.source.value.replace(/\.js$/,'.d.ts')),seen).get(s.local.name);assert(dep,`${file}: ${name}`);result.set(name,{...dep,name});}else{const d=declarations.get(s.local.name);assert(d,`${file}: ${name}`);add(name,d);}}
 }
 return result;
}
const manifest=JSON.parse(readFileSync(resolve(root,'package.json')));
const records=[];
for(const [subpath,entry]of Object.entries(manifest.exports))for(const item of exportsOf(resolve(root,entry.types))){const [name,data]=item;const route=routes[data.module];assert(route,`No documentation group for ${data.module}:${name}`);records.push({subpath:subpath==='.'?'koyuki':`koyuki/${subpath.slice(2)}`,name,module:data.module,route,declarations:data.declarations});}
records.sort((a,b)=>(a.subpath+'/'+a.name).localeCompare(b.subpath+'/'+b.name));
const catalog='website/api-inventory.json';
const stringify=JSON.stringify(records,null,2)+'\n';
if(process.argv.includes('--write'))writeFileSync(resolve(root,catalog),stringify);else assert.equal(readFileSync(resolve(root,catalog),'utf8'),stringify,'Public API changed: run npm run docs:api:update and review coverage.');
const pages=JSON.parse(readFileSync(resolve(root,'website/pages.json')));const known=new Map(pages.map(p=>[p.path,p]));
for(const record of records){assert(known.has(record.route),`Missing route ${record.route}`);const text=readFileSync(resolve(root,'website/content',known.get(record.route).file),'utf8');assert(text.includes('## '),`Missing explanation ${record.route}`);}
const alphaRoot=resolve(root,'artifacts/issues-9-13/alpha8/package');
if(process.argv.includes('--compare-alpha')){
 assert(existsSync(alphaRoot),'Fetch fixed alpha.8 into artifacts/issues-9-13/alpha8 first.');
 const baseline={};const changes=[];for(const [subpath,entry]of Object.entries(manifest.exports)){const old=exportsOf(resolve(alphaRoot,entry.types));baseline[subpath]=Object.fromEntries(old);const now=exportsOf(resolve(root,entry.types));for(const name of new Set([...old.keys(),...now.keys()]))if(JSON.stringify(old.get(name)?.declarations)!==JSON.stringify(now.get(name)?.declarations))changes.push({subpath,name,kind:!old.has(name)?'added':!now.has(name)?'removed':'declaration-changed'});}
 writeFileSync(resolve(root,'website/alpha8-api-baseline.json'),JSON.stringify({version:'0.1.0-alpha.8',source:'npm registry tarball koyuki@0.1.0-alpha.8',exports:baseline},null,2)+'\n');
 writeFileSync(resolve(root,'website/alpha8-api-diff.json'),JSON.stringify(changes,null,2)+'\n');
}
const fixed=JSON.parse(readFileSync(resolve(root,'website/alpha8-api-baseline.json'),'utf8'));const delta=[];
for(const [subpath,entry]of Object.entries(manifest.exports)) {const old=new Map(Object.entries(fixed.exports[subpath]||{})), now=exportsOf(resolve(root,entry.types));for(const name of new Set([...old.keys(),...now.keys()])) if(JSON.stringify(old.get(name)?.declarations)!==JSON.stringify(now.get(name)?.declarations))delta.push({subpath,name,kind:!old.has(name)?'added':!now.has(name)?'removed':'declaration-changed'});}
assert.deepEqual(JSON.parse(readFileSync(resolve(root,'website/alpha8-api-diff.json'),'utf8')),delta,'alpha.8 comparison is stale. Review fixed baseline and regenerate diff with --compare-alpha.');
console.log(`Documented ${records.length} public exports across ${Object.keys(manifest.exports).length} entry points; no unmapped exports.`);
