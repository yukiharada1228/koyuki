import fs from 'node:fs';import path from 'node:path';import cp from 'node:child_process';import assert from 'node:assert/strict';import crypto from 'node:crypto';
fs.mkdirSync('evidence',{recursive:true});const evidence=fs.mkdtempSync('evidence/validation-');
const run=(label,command,args,env=process.env)=>{const r=cp.spawnSync(command,args,{encoding:'utf8',env,maxBuffer:12*1024*1024});fs.writeFileSync(path.join(evidence,label+'.log'),r.stdout+r.stderr);assert.equal(r.status,0,label+': '+r.stdout+r.stderr);};
const results=[];
for(const [version,compiler]of [['7.0.2','typescript'],['6.0.3','ts6']]){
 const tag='ts'+version[0],out=path.resolve(evidence,'compiled-'+tag);
 const config=path.join(evidence,tag+'.json');fs.writeFileSync(config,JSON.stringify({extends:path.resolve('tsconfig.json'),compilerOptions:{noEmit:false,declaration:true,noEmitOnError:true,rootDir:path.resolve('.'),outDir:out},include:[path.resolve('*.ts'),path.resolve('*.tsx')],exclude:[path.resolve('compiled'),path.resolve('evidence')]}));
 run(tag+'-emit',process.execPath,['node_modules/'+compiler+'/bin/tsc','-p',config]);
 const declarationDir=path.resolve(evidence,'declaration-'+tag);fs.mkdirSync(path.join(declarationDir,'api'),{recursive:true});for(const f of fs.readdirSync(out).filter(f=>f.endsWith('.d.ts')))fs.copyFileSync(path.join(out,f),path.join(declarationDir,'api',f));
 fs.writeFileSync(path.join(declarationDir,'client.tsx'),`import {createServerRoot} from 'koyuki/react-server';
import {creation,change,cancellation,BookingService,type ServiceProps} from './api/app.js';
import type {CreateInput,ChangeInput,CancelInput,ActorId} from './api/model.js';
import type {BookingReport} from './api/use-case.js';
export function connect(root:ReturnType<typeof createServerRoot>,input:CreateInput,edit:ChangeInput,cancel:CancelInput,actor:ActorId,props:ServiceProps):Promise<BookingReport>{
 if(false){
  // @ts-expect-error declarations retain the actor and booking ID distinction
  root.execute(creation,{...input,id:actor});
  // @ts-expect-error declarations retain the operation command variant
  root.execute(change,input);
  // @ts-expect-error component actor props retain their brand
  <BookingService {...props} actor={input.id}/>;
 }
 root.execute(creation,input).then(report=>{
  const selectedInput:string|undefined=report.observations[0]?.input;
  const selectedResult:string|undefined=report.observations[0]?.result;
  // @ts-expect-error generated declarations preserve the selected result type
  const wrong:number=report.observations[0]!.result;
  void selectedInput;void selectedResult;void wrong;
 });
 root.execute(change,edit);root.execute(cancellation,cancel);
 return root.execute(creation,input);
}
`);
 fs.writeFileSync(path.join(declarationDir,'tsconfig.json'),JSON.stringify({compilerOptions:{noEmit:true,strict:true,target:'ES2022',module:'NodeNext',moduleResolution:'NodeNext',jsx:'react-jsx',types:['node']},files:['client.tsx']}));
 run(tag+'-declaration-client',process.execPath,['node_modules/'+compiler+'/bin/tsc','-p',path.join(declarationDir,'tsconfig.json')]);
 for(const mode of ['development','production']){
  run(tag+'-'+mode+'-tests',process.execPath,['--test',path.join(out,'domain.test.js'),path.join(out,'contracts.test.js'),path.join(out,'capture-boundary.test.js'),path.join(out,'refund.test.js')],{...process.env,NODE_ENV:mode});
  run(tag+'-'+mode+'-demo',process.execPath,[path.join(out,'main.js')],{...process.env,NODE_ENV:mode});
  run(tag+'-'+mode+'-refund-demo',process.execPath,[path.join(out,'refund-demo.js')],{...process.env,NODE_ENV:mode});
 }
 results.push({version,declarations:true,declarationClient:true,modes:['development','production'],testsPerMode:29});
}
const lock=JSON.parse(fs.readFileSync('package-lock.json'));const pkg=lock.packages['node_modules/koyuki'];assert.equal(pkg.version,process.env.KOYUKI_EXPECTED_VERSION??'0.1.0-alpha.11');assert(pkg.resolved.startsWith('file:'));
const exports=JSON.parse(fs.readFileSync('node_modules/koyuki/package.json')).exports;
fs.writeFileSync(path.join(evidence,'result.json'),JSON.stringify({evidence,package:pkg,exports,results,sourceFiles:Object.fromEntries(fs.readdirSync('.').filter(f=>/\.(tsx?|mjs|json)$/.test(f)&&fs.statSync(f).isFile()).map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')]))},null,2));
fs.writeFileSync('evidence/latest-validation.txt',evidence+'\n');console.log(JSON.stringify({evidence,results},null,2));
