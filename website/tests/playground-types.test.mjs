import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
const root=resolve(import.meta.dirname,'../..');
const files=JSON.parse(readFileSync(join(root,'website/.playground.json'),'utf8'));
const code=path=>typeof files[path]==='string'?files[path]:files[path].code;
test('playground exports the implemented preview surface with exact SDK declarations',()=>{
  const manifest=JSON.parse(code('/node_modules/koyuki/package.json'));
  assert.equal(manifest.types,'index.d.ts');
  for(const name of ['workflow','result'])assert.equal(code('/node_modules/koyuki/'+name+'.d.ts'),readFileSync(join(root,'dist',name+'.d.ts'),'utf8'));
  assert.equal(code('/node_modules/koyuki/index.d.ts'),"export { workflow } from './workflow.js';\nexport { ok, err } from './result.js';\n");
});
test('exported playground preserves strict inference and runtime without a published SDK',()=>{
  mkdirSync(join(root,'artifacts'),{recursive:true});
  const project=mkdtempSync(join(root,'artifacts/playground-type-test-'));
  for(const [path,value]of Object.entries(files)){
    const target=resolve(project,'.'+path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,typeof value==='string'?value:value.code);
  }
  writeFileSync(join(project,'client.ts'),readFileSync(join(root,'website/tests/fixtures/playground-types/client.ts')));
  writeFileSync(join(project,'package.json'),JSON.stringify({private:true,type:'commonjs'}));
  writeFileSync(join(project,'tsconfig.json'),JSON.stringify({compilerOptions:{strict:true,noEmit:true,target:'ES2022',module:'ESNext',moduleResolution:'Bundler',types:[],lib:['ES2022','DOM'],skipLibCheck:false},files:['playground-domain.ts','index.ts','client.ts']}));
  const result=spawnSync(process.execPath,[join(root,'node_modules/typescript/bin/tsc'),'-p',join(project,'tsconfig.json'),'--pretty','false'],{encoding:'utf8'});
  writeFileSync(join(project,'check.log'),result.stdout+result.stderr);
  assert.equal(result.status,0,result.stdout+result.stderr+'\nConsumer: '+project);
  const sdk=createRequire(import.meta.url)(join(project,'node_modules/koyuki/index.js'));
  assert.deepEqual(Object.keys(sdk).sort(),['err','ok','workflow']);
  const rule=sdk.workflow('validate',input=>typeof input==='number'?sdk.ok(input):sdk.err('Invalid')).then('double',input=>sdk.ok(input*2));
  assert.deepEqual(rule.run(3),{ok:true,value:6});assert.deepEqual(rule.run('3'),{ok:false,error:'Invalid'});
});
