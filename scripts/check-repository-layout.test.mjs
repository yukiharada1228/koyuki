import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,copyFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=resolve(import.meta.dirname,'..');
for(const [name,index,nested,expected] of [
  ['reachable',"export * from './nested/rule.js';",'export const rule = 1;',null],
  ['dynamic-reachable',"export const load = () => import('./nested/rule.js');",'export const rule = 1;',null],
  ['type-reachable',"export type Rule = typeof import('./nested/rule.js');",'export const rule = 1;',null],
  ['type-forbidden',"export * from './nested/rule.js';","export type Rule = typeof import('unapproved-package');",'Unexpected runtime dependency'],
  ['dynamic-forbidden',"export * from './nested/rule.js';","export const load = () => import('unapproved-package');",'Unexpected runtime dependency'],
  ['dynamic-escape',"export const load = () => import('../../../outside.js');",'export {};','Runtime escapes package'],
  ['dynamic-expression',"export * from './nested/rule.js';","export const load = (name: string) => import(name);",'Dynamic import needs a literal target'],
  ['unreachable','export {};','export const rule = 1;','Unreachable runtime files'],
  ['business-react-dependency',"export * from './nested/rule.js';","import 'react';",'Unexpected runtime dependency'],
  ['forbidden-dependency',"export * from './nested/rule.js';","import 'unapproved-package';",'Unexpected runtime dependency'],
  ['escape',"export * from '../../../outside.js';",'export {};','Runtime escapes package'],
]) test('package inventory includes nested sources: '+name,()=>{
  mkdirSync(join(root,'artifacts'),{recursive:true});
  const fixture=mkdtempSync(join(root,'artifacts/package-layout-'));
  for(const directory of ['scripts','packages/koyuki/src/nested','tests'])mkdirSync(join(fixture,directory),{recursive:true});
  copyFileSync(join(root,'scripts/check-repository-layout.mjs'),join(fixture,'scripts/check-repository-layout.mjs'));
  for(const entry of ['core.ts','testing.ts','react-server.ts'])writeFileSync(join(fixture,'packages/koyuki/src',entry),'export {};');
  writeFileSync(join(fixture,'packages/koyuki/src/index.ts'),index);
  writeFileSync(join(fixture,'packages/koyuki/src/nested/rule.ts'),nested);
  const result=spawnSync(process.execPath,[join(fixture,'scripts/check-repository-layout.mjs')],{encoding:'utf8',timeout:10000});
  writeFileSync(join(fixture,'result.log'),result.stdout+result.stderr);
  if(expected){assert.notEqual(result.status,0);assert.ok(result.stderr.includes(expected),result.stderr);}
  else {assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/5 source files, 4 entries/);}
});
