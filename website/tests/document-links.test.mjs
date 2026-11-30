import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkDocumentLinks} from '../check-document-links.mjs';
const svg = {'/icons/utility.svg': '<svg><symbol id="heading-link"/></svg>'};
test('document, source and local fragment links keep their targets', () => {
  checkDocumentLinks([{path:'/learn',html:'<h2 id="start"></h2><a href="#start">Here</a><a href="/reference#api">API</a><a href="/sources/example.ts">Source</a>'}, {path:'/reference',html:'<h2 id="api"></h2>'}], {'/sources/example.ts':'example.ts'}, svg);
});
test('unknown document links still fail', () => {
  assert.throws(()=>checkDocumentLinks([{path:'/learn',html:'<a href="/missing">Missing</a>'}],{},svg),/Broken site link/);
});
test('unknown heading links still fail', () => {
  assert.throws(()=>checkDocumentLinks([{path:'/learn',html:'<a href="#missing">Missing</a>'}],{},svg),/Broken heading link/);
});
test('valid SVG symbol references are not document navigation', () => {
  checkDocumentLinks([{path:'/learn',html:'<svg><use href="/icons/utility.svg#heading-link"/></svg>'}],{},svg);
});
test('unknown SVG files fail', () => {
  assert.throws(()=>checkDocumentLinks([{path:'/learn',html:'<use href="/icons/missing.svg#heading-link"/>'}],{},svg),/Broken SVG reference/);
});
test('unknown SVG symbols fail', () => {
  assert.throws(()=>checkDocumentLinks([{path:'/learn',html:'<use href="/icons/utility.svg#missing"/>'}],{},svg),/Broken SVG reference/);
});
test('an invalid second symbol cannot hide behind a valid first reference', () => {
  assert.throws(()=>checkDocumentLinks([{path:'/learn',html:'<use href="/icons/utility.svg#heading-link"/><use href="/icons/utility.svg#missing"/>'}],{},svg),/Broken SVG reference/);
});
test('SVG references require an explicit symbol', () => {
  assert.throws(()=>checkDocumentLinks([{path:'/learn',html:'<use href="/icons/utility.svg"/>'}],{},svg),/Broken SVG reference/);
});

test('data attributes do not count as SVG symbol IDs', () => {
  assert.throws(()=>checkDocumentLinks([{path:'/learn',html:'<use href="/icons/utility.svg#missing"/>'}],{}, {'/icons/utility.svg':'<svg><symbol data-id="missing" id="heading-link"/></svg>'}),/Broken SVG reference/);
});
test('single-quoted SVG IDs are accepted', () => {
  checkDocumentLinks([{path:'/learn',html:'<use href="/icons/utility.svg#heading-link"/>'}],{}, {'/icons/utility.svg':"<svg><symbol id='heading-link'/></svg>"});
});

test('broken SVG preflight preserves the previous generated site', () => {
  const root=resolve(import.meta.dirname,'../..');
  mkdirSync(join(root,'artifacts'),{recursive:true});
  const fixture=mkdtempSync(join(root,'artifacts/document-link-config-'));
  cpSync(join(root,'website'),join(fixture,'website'),{recursive:true});
  mkdirSync(join(fixture,'examples'),{recursive:true});
  cpSync(join(root,'examples/react-server-expenses'),join(fixture,'examples/react-server-expenses'),{recursive:true});
  mkdirSync(join(fixture,'scripts'),{recursive:true});
  cpSync(join(root,'scripts/fixtures'),join(fixture,'scripts/fixtures'),{recursive:true});
  const content=join(fixture,'website/content/learn/index.md');
  writeFileSync(content,readFileSync(content,'utf8')+'\n<svg><use href="/icons/utility.svg#missing-fixture-symbol"/></svg>\n');
  mkdirSync(join(fixture,'.build/website'),{recursive:true});
  const sentinel=join(fixture,'.build/website/kept.html');
  writeFileSync(sentinel,'Prior generated content');
  const result=spawnSync(process.execPath,[join(fixture,'website/build.mjs')],{encoding:'utf8',timeout:10000});
  writeFileSync(join(fixture,'build.log'),result.stdout+result.stderr);
  assert.notEqual(result.status,0);
  assert.match(result.stderr,/Broken SVG reference \/learn: \/icons\/utility.svg#missing-fixture-symbol/);
  assert.equal(readFileSync(sentinel,'utf8'),'Prior generated content');
  assert.equal(existsSync(join(fixture,'artifacts/website-builds')),false);
});

test('data-id cannot satisfy a document fragment target', () => {
  assert.throws(() => checkDocumentLinks([{path:'/learn',html:'<h2 data-id="missing"></h2><a href="#missing">Go</a>'}],{},svg), /Broken heading link/);
});
test('data-href is not an anchor or SVG connection', () => {
  checkDocumentLinks([{path:'/learn',html:'<a data-href="/missing">Text</a><use data-href="/missing.svg#missing"/>'}],{},svg);
});
test('an actual href after a data-href is still validated', () => {
  assert.throws(() => checkDocumentLinks([{path:'/learn',html:'<a data-href="/learn" href="/missing">Go</a>'}],{},svg), /Broken site link/);
  assert.throws(() => checkDocumentLinks([{path:'/learn',html:'<use data-href="/icons/utility.svg#heading-link" href="/icons/utility.svg#missing"/>'}],{},svg), /Broken SVG reference/);
});
test('fragment targets allow attribute order and either ID quote style', () => {
  checkDocumentLinks([{path:'/learn',html:`<h2 class="doc-heading" id='start'></h2><a href="#start">Go</a>`}],{},svg);
});

test('duplicate document targets fail before link resolution',()=>{
 assert.throws(()=>checkDocumentLinks([{path:'/learn',html:'<h2 id="same"></h2><h3 id="same"></h3><a href="#same">Go</a>'}],{},svg),/Duplicate document ID \/learn: same/);
});
test('different documents may reuse the same fragment ID',()=>{
 checkDocumentLinks([{path:'/learn',html:'<h2 id="same"></h2>'},{path:'/reference',html:'<h2 id="same"></h2>'}],{},svg);
});
test('data-id does not create a duplicate target',()=>{
 checkDocumentLinks([{path:'/learn',html:'<h2 id="same"></h2><p data-id="same">Text</p>'}],{},svg);
});
