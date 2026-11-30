import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHeadingIds} from '../heading-ids.mjs';
test('ordinary repeated headings retain stable suffixes',()=>{
  const next=createHeadingIds();assert.deepEqual(['rule','rule','rule'].map(next),['rule','rule-1','rule-2']);
});
test('a literal numbered heading cannot reuse an allocated suffix',()=>{
  const next=createHeadingIds();assert.deepEqual(['rule','rule','rule-1'].map(next),['rule','rule-1','rule-1-1']);
});
test('an allocated literal suffix is skipped by subsequent duplicates',()=>{
  const next=createHeadingIds();assert.deepEqual(['rule','rule-1','rule'].map(next),['rule','rule-1','rule-2']);
});
test('documents own separate ID scopes',()=>{
  const first=createHeadingIds(),second=createHeadingIds();assert.equal(first('rule'),'rule');assert.equal(first('rule'),'rule-1');assert.equal(second('rule'),'rule');
});
