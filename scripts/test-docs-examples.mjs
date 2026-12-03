import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,copyFileSync,rmSync,existsSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createChallenges} from '../website/challenge-source.mjs';
const root=resolve(import.meta.dirname,'..'),temp=mkdtempSync(join(tmpdir(),'koyuki-current-docs-'));
function run(cmd,args,cwd=temp){const r=spawnSync(cmd,args,{cwd,encoding:'utf8'});if(r.status!==0)throw Error(r.stdout+r.stderr);return r.stdout;}
let passed=false;
try {
 run('npm',['run','build'],root);
 const packed=JSON.parse(run('npm',['pack',...(process.env.KOYUKI_PACKAGE_SPEC?[process.env.KOYUKI_PACKAGE_SPEC]:[]),'--ignore-scripts','--json','--pack-destination',temp],root))[0];
 writeFileSync(join(temp,'package.json'),JSON.stringify({private:true,type:'module',dependencies:{koyuki:`file:./${packed.filename}`,valibot:'1.5.0'},devDependencies:{typescript:'7.0.2',tsx:'4.23.15','@types/react':'^19.3.0'}}));
 const readmeExamples=[...readFileSync(join(root,'README.md'),'utf8').matchAll(/```tsx\r?\n([\s\S]*?)```/g)];
 if(!readmeExamples.length)throw Error('README has no executable React example');
 for(const [index,example]of readmeExamples.entries())writeFileSync(join(temp,'readme-'+index+'.tsx'),example[1]);
 for(const name of ['execution-trace-reference.ts','execution-trace-check.ts','positive-reference.ts','react-server.tsx','dynamic-operation-reference.tsx','dynamic-operation-reference-check.ts','react-server-check.ts','react-server-domain.ts','playground-domain.ts','playground-host.ts','tooling-check.ts','schema-reference.ts','flow-reference.ts','model-reference.ts','result-reference.ts','from-throwable-reference.ts','from-promise-reference.ts','validation-reference.ts','workflow-branch-reference.ts','core-reference-check.ts','submission-reference-domain.ts','submission-reference-ports.ts','mutation-reference.ts','action-reference.ts','process-reference.ts','collection-effects-reference.ts','execution-reference-check.ts','replay-reference.ts','replay-reference-check.ts','retry-reference.ts','retry-reference-check.ts','audit-reference.ts','audit-reference-check.ts','transaction-reference.ts','transaction-reference-check.ts','declaration-rules-reference.ts','declaration-targets-reference.ts','declaration-groups-reference.ts','declarations-reference-check.ts'])copyFileSync(join(root,'website/examples',name),join(temp,name));
 const challenges=createChallenges(readFileSync(join(root,'website/examples/playground-domain.ts'),'utf8'));
 for(const [index,challenge] of challenges.entries()){
  writeFileSync(join(temp,`challenge-${index}-initial.ts`),challenge.initial);
  writeFileSync(join(temp,`challenge-${index}-solution.ts`),challenge.solution);
 }
 mkdirSync(join(temp,'expenses'));
 for(const name of ['domain.ts','application.tsx','ports.ts','repository.ts','lesson.ts','policy.tsx','verify.ts','inspect.ts','inspection-example.ts','verify-inspection.ts','composition.tsx','verify-composition.tsx'])copyFileSync(join(root,'examples/react-server-expenses',name),join(temp,'expenses',name));
 mkdirSync(join(temp,'study'));
 for(const name of ['extension.tsx','verify.tsx'])copyFileSync(join(root,'scripts/fixtures/react-authoring-study',name),join(temp,'study',name));
 writeFileSync(join(temp,'narrowed-results.ts'),`import type { ModelExploration, SequenceSampling } from 'koyuki/testing';\n`+
  [['finite','ModelExploration',['passed','limited','counterexample','defect']],['sampling','SequenceSampling',['sampled','counterexample','defect']]].flatMap(([prefix,type,kinds])=>kinds.map(kind=>
   `export function ${prefix}_${kind}(value: ${type}<number, string>) {\n  if (value.kind !== '${kind}') throw Error('Unexpected result');\n  return value;\n}\n`)).join(''));
 copyFileSync(join(root,'scripts/fixtures/docs-examples/generic-declarations.ts'),join(temp,'generic-declarations.ts'));
 copyFileSync(join(root,'scripts/fixtures/docs-examples/runtime-consumer.ts'),join(temp,'consumer.ts'));
 copyFileSync(join(root,'scripts/fixtures/docs-examples/react-free-consumer.mjs'),join(temp,'react-free-consumer.mjs'));
 copyFileSync(join(root,'scripts/fixtures/package/reject-react.mjs'),join(temp,'reject-react.mjs'));
 // Defer each README module until its original position in the contract sequence.
 writeFileSync(join(temp,'readme-examples.ts'),'export const readmeExamples = ['+
  readmeExamples.map((_,index)=>`() => import('./readme-${index}.js')`).join(',')+'];');
 writeFileSync(join(temp,'tsconfig.json'),JSON.stringify({compilerOptions:{target:'ES2022',module:'NodeNext',moduleResolution:'NodeNext',strict:true,types:[],jsx:'react-jsx',outDir:'out',declaration:true},include:['*.ts','*.tsx','expenses/*.ts','expenses/*.tsx','study/*.tsx']}));
 run('npm',['install','--ignore-scripts','--no-audit','--no-fund']);
 const compiler=join(temp,'node_modules/typescript/bin/tsc');
 for(const version of ['7.0.2','6.0.3']) {
  if(version.startsWith('6'))run('npm',['install','--save-dev','typescript@'+version,'--ignore-scripts','--no-audit','--no-fund']);
  if(existsSync(join(temp,'declaration-client.ts')))unlinkSync(join(temp,'declaration-client.ts'));
  run(process.execPath,[compiler,'-p',join(temp,'tsconfig.json')]);
  run(process.execPath,['--import','./reject-react.mjs','react-free-consumer.mjs']);
  copyFileSync(join(root,'scripts/fixtures/docs-examples/declaration-client.ts'),join(temp,'declaration-client.ts'));
  run(process.execPath,[compiler,'-p',join(temp,'tsconfig.json'),'--noEmit']);
  run(process.execPath,['out/consumer.js']);
  run(process.execPath,['--input-type=module','-e',"process.env.NODE_ENV='production';await import('./out/consumer.js')"]);
  console.log(`Current documentation: TypeScript ${version}, public imports, declarations and declaration consumer, invalid input/ID rejection, React-free domain, ${readmeExamples.length} exact README example(s), and development/production execution passed`);
 }
 passed=true;
}finally{
 if(passed)rmSync(temp,{recursive:true,force:true});
 else console.error('Preserved failing documentation consumer:',temp);
}
