import { parse } from '@babel/parser';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, basename, resolve } from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
const routes = {
 'result':'/reference/result','workflow':'/reference/workflow','validation':'/reference/validation',
 'action':'/reference/pipelines/defineAction','command':'/reference/pipelines/declarations','process':'/reference/pipelines/process','model':'/reference/pipelines/declarations','use-case':'/reference/pipelines/declarations','use-case-group':'/reference/pipelines/declarations','business':'/reference/pipelines/declarations','collection-effects':'/reference/pipelines/collectEffects',
 'execution-observation':'/reference/contracts/observation',
 'replay':'/reference/contracts/withReplay','observation':'/reference/contracts/observation','transaction':'/reference/contracts/transactions','audit':'/reference/contracts/auditRecord','retry':'/reference/contracts/retryEffect',
 'structure':'/reference/tooling/describeFlow','schema':'/reference/tooling/schemaParser','testing':'/reference/tooling/model-testing','testing-sequences':'/reference/tooling/model-testing'
};
const reactApiPages = {
 createServerRoot: 'createServerRoot', ServerRootOptions: 'createServerRoot',
 defineServerOperation: 'defineServerOperation', ServerOperationDefinition: 'defineServerOperation',
 ServerOperation: 'ServerOperation', ServerOperationProps: 'ServerOperation',
};
const referenceOverrides = {
 'result:fromThrowable': '/reference/result/fromThrowable',
 'result:fromPromise': '/reference/result/fromPromise',
 'workflow:bindMutation': '/reference/pipelines/bindMutation',
 'workflow:Mutation': '/reference/pipelines/bindMutation',
};
function documentationRoute(module, name) {
 if (module !== 'react-server') return referenceOverrides[module + ':' + name] ?? routes[module];
 assert(Object.hasOwn(reactApiPages, name), `No React API page for ${name}`);
 return '/reference/react-server/' + reactApiPages[name];
}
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
const packageReadme=readFileSync(resolve(root,'packages/koyuki/README.md'),'utf8');
const entryRows=[...packageReadme.matchAll(/^\|\s*`([^`]+)`\s*\|\s*\[[^\]]+\]\(([^)]+)\)/gm)];
const documentedEntries=new Map(entryRows.map(row=>[row[1],row[2]]));
assert.equal(documentedEntries.size,entryRows.length,'Duplicate package README entry');
assert.equal(documentedEntries.size,Object.keys(manifest.exports).length,'Package README must cover every public entry');
for(const [subpath,entry]of Object.entries(manifest.exports)){
 const name=subpath==='.'?'koyuki':`koyuki/${subpath.slice(2)}`;
 const source='src/'+basename(entry.types,'.d.ts')+'.ts';
 assert.equal(documentedEntries.get(name),source,`Package README entry is missing or stale: ${name}`);
 readFileSync(resolve(root,'packages/koyuki',source),'utf8');
}
const records=[];
for(const [subpath,entry]of Object.entries(manifest.exports))for(const item of exportsOf(resolve(root,entry.types))){const [name,data]=item;const route=documentationRoute(data.module,name);assert(route,`No documentation group for ${data.module}:${name}`);records.push({subpath:subpath==='.'?'koyuki':`koyuki/${subpath.slice(2)}`,name,module:data.module,route,declarations:data.declarations});}
records.sort((a,b)=>(a.subpath+'/'+a.name).localeCompare(b.subpath+'/'+b.name));
const catalog='website/api-inventory.json';
const stringify=JSON.stringify(records,null,2)+'\n';
if(process.argv.includes('--write'))writeFileSync(resolve(root,catalog),stringify);else assert.equal(readFileSync(resolve(root,catalog),'utf8'),stringify,'Public API changed: run npm run docs:api:update and review coverage.');
const pages=JSON.parse(readFileSync(resolve(root,'website/pages.json')));const known=new Map(pages.map(p=>[p.path,p]));
for(const record of records){assert(known.has(record.route),`Missing route ${record.route}`);const text=readFileSync(resolve(root,'website/content',known.get(record.route).file),'utf8');assert(text.includes('## '),`Missing explanation ${record.route}`);}
console.log(`Documented ${records.length} current public exports across ${Object.keys(manifest.exports).length} entry points.`);
