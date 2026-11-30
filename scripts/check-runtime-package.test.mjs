import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,copyFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
for (const script of ['check-runtime-package.mjs', 'test-react-server-package.mjs']) test(script + ' preserves its failing isolated consumer',()=>{
  const root=resolve(import.meta.dirname,'..');
  mkdirSync(join(root,'artifacts'),{recursive:true});
  const fixture=mkdtempSync(join(root,'artifacts/package-retention-'));
  mkdirSync(join(fixture,'scripts/shared'),{recursive:true});
  copyFileSync(join(root,'scripts/shared/repository-command.mjs'),join(fixture,'scripts/shared/repository-command.mjs'));
  copyFileSync(join(root,'scripts',script),join(fixture,'scripts',script));
  // Fail pack locally, before install; do not mutate the real package or network.
  writeFileSync(join(fixture,'package.json'),'{');
  const result=spawnSync(process.execPath,[join(fixture,'scripts',script)],{encoding:'utf8',timeout:10000});
  writeFileSync(join(fixture,'result.log'),result.stdout+result.stderr);
  assert.notEqual(result.status,0);
  const retained=result.stderr.match(/Preserved failing (?:React server|package) consumer: (.+)/)?.[1];
  assert.ok(retained,result.stderr);
  assert.ok(existsSync(retained),'the reported failing consumer must still exist');
  assert.match(result.stderr,/EJSONPARSE/,'the intended fixture failure must cause the check to stop');
});

for(const name of ['react','react/jsx-runtime','react-reconciler']) test('business preload rejects '+name,()=>{
  const guard=resolve(import.meta.dirname,'fixtures/package/reject-react.mjs');
  const result=spawnSync(process.execPath,['--import',guard,'--input-type=module','-e',`await import(${JSON.stringify(name)})`],{encoding:'utf8',timeout:10000});
  assert.notEqual(result.status,0);
  assert.ok(result.stderr.includes('Business entry loaded React: '+name),result.stderr);
});
test('business preload preserves unrelated module loading',()=>{
  const guard=resolve(import.meta.dirname,'fixtures/package/reject-react.mjs');
  const result=spawnSync(process.execPath,['--import',guard,'--input-type=module','-e',"await import('node:fs')"],{encoding:'utf8',timeout:10000});
  assert.equal(result.status,0,result.stderr);
});
