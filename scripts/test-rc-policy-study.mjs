import {mkdirSync,mkdtempSync,cpSync,writeFileSync,readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=resolve(import.meta.dirname,'..');mkdirSync(join(root,'artifacts'),{recursive:true});
const evidence=mkdtempSync(join(root,'artifacts/rc-policy-consumer-')),consumer=join(evidence,'consumer');
cpSync(join(root,'scripts/fixtures/rc-policy-study'),consumer,{recursive:true});
function run(label,command,args,env=process.env){const r=spawnSync(command,args,{cwd:consumer,env,encoding:'utf8',maxBuffer:8*1024*1024});writeFileSync(join(evidence,label+'.log'),r.stdout+r.stderr);if(r.status!==0)throw Error(label+' failed: '+evidence+'\n'+r.stdout+r.stderr);}
run('install','npm',['install','--ignore-scripts','--no-audit','--no-fund','--registry=https://registry.npmjs.org']);
const installed=JSON.parse(readFileSync(join(consumer,'package-lock.json'))).packages['node_modules/koyuki'];
if(installed.version!=='1.0.0-rc.1'||!installed.resolved.startsWith('https://registry.npmjs.org/'))throw Error('Expected the published RC, without local source aliases');
for(const [tag,compiler] of [['ts6','ts6'],['ts7','typescript']]){
 const output=join(consumer,'evidence',tag);run(tag+'-emit',process.execPath,['node_modules/'+compiler+'/bin/tsc','--noEmit','false','--declaration','--outDir',output]);
 const declarations=join(consumer,'declarations-'+tag);mkdirSync(declarations,{recursive:true});
 for(const file of ['app','domain'])cpSync(join(output,file+'.d.ts'),join(declarations,file+'.d.ts'));
 writeFileSync(join(declarations,'client.tsx'),`import {createServerRoot} from 'koyuki/react-server';
import {refundReview,RefundReviewService,type Reviews} from './app.js';
import type {ReviewInput,Decision,Policy,ReviewError} from './domain.js';
import type {Result} from 'koyuki/core';
export function client(root:ReturnType<typeof createServerRoot>,input:ReviewInput,reviews:Reviews,policy:Policy):Promise<Result<Decision,ReviewError|'InputMismatch'>>{
 const node=<RefundReviewService reviews={reviews} role="admin" policy={policy}/>;void node;
 if(false){
  // @ts-expect-error invalid input must remain rejected after declaration emit
  root.execute(refundReview,{requestId:'bad'});
  // @ts-expect-error invalid role remains rejected
  <RefundReviewService reviews={reviews} role="guest" policy={policy}/>;
 }
 return root.execute(refundReview,input);
}`);
 run(tag+'-declaration-client',process.execPath,['node_modules/'+compiler+'/bin/tsc','--ignoreConfig','--noEmit','--strict','--target','ES2022','--module','NodeNext','--jsx','react-jsx',join(declarations,'client.tsx')]);
 // The tests consume emitted JavaScript, not tsx or repository source aliases.
 for(const mode of ['development','production'])run(tag+'-'+mode,process.execPath,['--test',join(output,'study.test.js')],{...process.env,NODE_ENV:mode});
}
writeFileSync(join(evidence,'summary.json'),JSON.stringify({package:'koyuki@1.0.0-rc.1',consumer,compilers:['6.0.3','7.0.2'],modes:['development','production'],testsPerMode:6,installed,generatedDeclarationClients:true},null,2));
console.log(evidence);
