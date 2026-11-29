// Research-only installed consumers: never imported by Koyuki's runtime or build.
import { mkdtempSync, cpSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
assert(existsSync(join(root,'dist/index.js')),'Run npm run build before research; this script does not silently rebuild the working tree.');
const workspace=mkdtempSync(join(root,'artifacts/framework-reference-'));
const run=(command,args,cwd=workspace)=>{
 const result=spawnSync(command,args,{cwd,encoding:'utf8',env:{...process.env,LANGCHAIN_TRACING_V2:'false',LANGSMITH_TRACING:'false'},maxBuffer:12*1024*1024});
 assert.equal(result.status,0,`${command} ${args.join(' ')}\n${result.stdout}\n${result.stderr}`);return result.stdout;
};
const packed=JSON.parse(run('npm',['pack','--ignore-scripts','--pack-destination',workspace,'--json'],root))[0];
cpSync(join(root,'scripts/fixtures/framework-reference'),workspace,{recursive:true});
writeFileSync(join(workspace,'package.json'),JSON.stringify({name:'koyuki-framework-reference-research',private:true,type:'module',dependencies:{'@langchain/core':'1.5.1',react:'19.3.1',effect:'4.1.7',koyuki:`file:./${packed.filename}`},devDependencies:{typescript:'7.0.2','@types/react':'19.3.0','@cloudflare/workers-types':'5.20261128.1'}},null,2));
writeFileSync(join(workspace,'install.log'),run('npm',['install','--ignore-scripts','--no-audit','--no-fund']));
writeFileSync(join(workspace,'runtime.log'),run('node',['--test','langchain-probe.mjs','contrast.mjs']));
for(const version of ['7.0.2','6.0.3']){
 if(version==='6.0.3')run('npm',['install','--save-dev',`typescript@${version}`,'--ignore-scripts','--no-audit','--no-fund']);
 writeFileSync(join(workspace,`types-${version}.log`),run('npx',['tsc','-p','tsconfig.json']));
 writeFileSync(join(workspace,`declaration-${version}.log`),run('npx',['tsc','-p','tsconfig.client.json']));
 writeFileSync(join(workspace,`workers-control-${version}.log`),run('npx',['tsc','-p','tsconfig.workers-control.json']));
 const upstream=spawnSync('npx',['tsc','-p','tsconfig.workers-result.json'],{cwd:workspace,encoding:'utf8'});
 const diagnostic=upstream.stdout+upstream.stderr;
 assert([1,2].includes(upstream.status),`Expected compiler diagnostics, got ${upstream.status}: ${diagnostic}`);
 assert.equal([...diagnostic.matchAll(/error TS\d+/g)].length,2,diagnostic);
 assert(diagnostic.includes("Cannot find name 'Storage'")&&diagnostic.includes("Property 'crypto'"),diagnostic);
 writeFileSync(join(workspace,`workers-result-${version}.expected-failure.log`),diagnostic);
}
writeFileSync(join(workspace,'generated-runtime.log'),run('node',['--input-type=module','-e',`import {pureApproval} from './declarations/types.js';const result=pureApproval({expense:{kind:'draft',amount:100},actor:{id:'manager',role:'manager'}});if(result._tag!=='Success')throw Error('GeneratedPureDomainFailed');console.log(result._tag);`]));
writeFileSync(join(workspace,'result.json'),JSON.stringify({workspace,packages:{langchain:'1.5.1',react:'19.3.1',effect:'4.1.7',koyuki:'local tarball; not registry alpha.8'},runtimeTests:16,typescript:['7.0.2','6.0.3'],sourceImports:false,externalBusinessIO:false,workersControl:'Koyuki passed, direct Effect Result reproduced upstream type errors without DOM/Node globals'},null,2));
console.log(readFileSync(join(workspace,'runtime.log'),'utf8'));
console.log(`Public-import reference research, TS6/7 and declaration client passed. Evidence: ${workspace}`);
