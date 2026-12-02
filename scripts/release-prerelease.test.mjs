import { test } from 'node:test';
import assert from 'node:assert/strict';
import { releaseChannel, validateRequest, validatePackage, successfulCheck, validatePack, validatePreparedRelease, publishedMetadataReady } from './release-prerelease.mjs';

const sha = 'a'.repeat(40);
const env = { GITHUB_REPOSITORY: 'yukiharada1228/koyuki', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main',
  INPUT_COMMIT: sha, GITHUB_SHA: sha, INPUT_VERSION: '0.1.0-alpha.12', INPUT_CHANNEL: 'alpha', DRY_RUN: 'true' };
test('manual main release accepts the same full SHA and alpha version', () => {
  validateRequest(env); validateRequest({ ...env, DRY_RUN: 'false' });
});
for (const [field, value] of [['GITHUB_REPOSITORY', 'fork/koyuki'], ['GITHUB_EVENT_NAME', 'push'], ['GITHUB_REF', 'refs/heads/topic'],
  ['INPUT_COMMIT', 'a'.repeat(7)], ['INPUT_COMMIT', 'b'.repeat(40)], ['INPUT_VERSION', '0.1.0'], ['INPUT_VERSION', '0.1.0-beta.1'],
  ['INPUT_VERSION', '0.1.0-alpha.1\ncommand'], ['DRY_RUN', 'yes'], ['INPUT_CHANNEL', 'latest'], ['INPUT_CHANNEL', 'rc'], ['INPUT_CHANNEL', undefined]]) {
  test(`rejects unsafe request: ${field}=${JSON.stringify(value)}`, () => assert.throws(() => validateRequest({ ...env, [field]: value })));
}
const pkg = { name: 'koyuki', version: env.INPUT_VERSION, repository: { url: 'git+https://github.com/yukiharada1228/koyuki.git' }, publishConfig: { tag: 'alpha', access: 'public' } };
test('package identity, version, alpha tag and public access must match', () => {
  validatePackage(pkg, env.INPUT_VERSION, 'alpha');
  for (const change of [{ name: 'other' }, { version: '0.1.0-alpha.13' }, { repository: { url: 'https://example.com' } },
    { publishConfig: { tag: 'latest', access: 'public' } }, { publishConfig: { tag: 'alpha', access: 'restricted' } }])
    assert.throws(() => validatePackage({ ...pkg, ...change }, env.INPUT_VERSION, 'alpha'));
});
const run = { head_sha: sha, head_branch: 'main', event: 'push', status: 'completed', conclusion: 'success', path: '.github/workflows/checks.yml' };
test('only successful push Checks for the exact main SHA permits preparation', () => {
  assert.equal(successfulCheck([run], sha), run);
  assert.throws(() => successfulCheck([], sha));
  for (const change of [{ head_sha: 'b'.repeat(40) }, { head_branch: 'topic' }, { event: 'pull_request' }, { status: 'in_progress' },
    { conclusion: 'failure' }, { conclusion: 'skipped' }, { path: '.github/workflows/unrelated.yml' }])
    assert.throws(() => successfulCheck([{ ...run, ...change }], sha));
});
test('unfiltered workflow lists still require every release condition', () => {
  const unrelated = [
    {...run, head_sha:'b'.repeat(40)},
    {...run, event:'pull_request'},
    {...run, head_branch:'topic'},
    {...run, conclusion:'failure'},
    {...run, path:'.github/workflows/publish.yml'},
  ];
  assert.throws(() => successfulCheck(unrelated, sha));
  assert.equal(successfulCheck([...unrelated, run], sha), run);
});
const pack = { name: 'koyuki', version: env.INPUT_VERSION, filename: `koyuki-${env.INPUT_VERSION}.tgz`, integrity: 'sha512-YWJj',
  files: [{ path: 'dist/index.js' }, { path: 'dist/index.d.ts' }, { path: 'package.json' }, { path: 'LICENSE' }, { path: 'README.md' }] };
test('release artifact rejects wrong names, versions, integrity and unshipped files', () => {
  validatePack(pack, env.INPUT_VERSION);
  for (const change of [{ name: 'other' }, { version: '0.1.0' }, { filename: '../other.tgz' }, { integrity: 'none' }, { files: [] },
    { files: [{ path: '.npmrc' }] }, { files: [{ path: 'node_modules/private.js' }] }, { files: [{ path: 'dist/../secret.js' }] }])
    assert.throws(() => validatePack({ ...pack, ...change }, env.INPUT_VERSION));
});

const rcEnv = {...env, INPUT_VERSION:'1.0.0-rc.1', INPUT_CHANNEL:'rc', DRY_RUN:'false'};
test('RC requires matching explicit version, channel and package publish tag', () => {
  validateRequest(rcEnv);
  validatePackage({...pkg,version:rcEnv.INPUT_VERSION,publishConfig:{tag:'rc',access:'public'}},rcEnv.INPUT_VERSION,'rc');
  assert.throws(()=>validatePackage({...pkg,version:rcEnv.INPUT_VERSION},rcEnv.INPUT_VERSION,'rc'));
  assert.throws(()=>validateRequest({...rcEnv,INPUT_CHANNEL:'alpha'}));
});
test('release channels reject beta, build suffixes, leading zeros and shell text', () => {
  assert.equal(releaseChannel('0.1.0-alpha.13'),'alpha');
  assert.equal(releaseChannel('1.0.0-rc.1'),'rc');
  for(const value of ['1.0.0-beta.1','1.0.0-rc.1+build','01.0.0-rc.1','1.0.0-rc.01','1.0.0-RC.1','1.0.0-rc.1\n','1.0.0-rc.1;echo bad',undefined])
    assert.throws(()=>releaseChannel(value));
});
const prepared={commit:sha,version:'1.0.0-rc.1',channel:'rc',dryRun:false,filename:'koyuki-1.0.0-rc.1.tgz',integrity:'sha512-YWJj',previousTags:{latest:'0.1.0-alpha.0',alpha:'0.1.0-alpha.13'}};
test('downloaded artifact must match actual workflow SHA, version and channel before publishing', () => {
  validatePreparedRelease(prepared,rcEnv);
  for(const change of [{commit:'b'.repeat(40)},{version:'1.0.0-rc.2'},{channel:'alpha'},{dryRun:true},{filename:'../other.tgz'},{integrity:'none'}])
    assert.throws(()=>validatePreparedRelease({...prepared,...change},rcEnv));
  assert.throws(()=>validatePreparedRelease(prepared,{...rcEnv,DRY_RUN:'true'}));
});
const published={versions:{[prepared.version]:{dist:{integrity:prepared.integrity}}},'dist-tags':{...prepared.previousTags,rc:prepared.version}};
test('RC metadata must preserve alpha and latest; delayed registry metadata is not success', () => {
  assert.equal(publishedMetadataReady(published,prepared),true);
  assert.equal(publishedMetadataReady({...published,versions:{}},prepared),false);
  assert.equal(publishedMetadataReady({...published,'dist-tags':prepared.previousTags},prepared),false);
  for(const tag of ['alpha','latest'])
    assert.throws(()=>publishedMetadataReady({...published,'dist-tags':{...published['dist-tags'],[tag]:prepared.version}},prepared));
  assert.throws(()=>publishedMetadataReady({...published,versions:{[prepared.version]:{dist:{integrity:'different'}}}},prepared));
});
test('alpha publication preserves an existing RC and latest', () => {
  const report={...prepared,channel:'alpha',version:'0.1.0-alpha.14',previousTags:{...prepared.previousTags,rc:'1.0.0-rc.1'}};
  const data={versions:{[report.version]:{dist:{integrity:report.integrity}}},'dist-tags':{...report.previousTags,alpha:report.version}};
  assert.equal(publishedMetadataReady(data,report),true);
  assert.throws(()=>publishedMetadataReady({...data,'dist-tags':{...data['dist-tags'],rc:'wrong'}},report));
});

test('publisher verifies bytes and identity before npm and passes only the chosen tag', async () => {
  const fs=await import('node:fs');const os=await import('node:os');const path=await import('node:path');
  const {createHash}=await import('node:crypto');const {spawnSync}=await import('node:child_process');
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'koyuki-release-policy-'));
  try {
    const bytes=Buffer.from('isolated test archive');
    const report={...prepared,integrity:'sha512-'+createHash('sha512').update(bytes).digest('base64')};
    fs.writeFileSync(path.join(temp,report.filename),bytes);
    const marker=path.join(temp,'npm-args');
    fs.writeFileSync(path.join(temp,'npm'),'#!/bin/sh\nprintf \'%s\\n\' "$@" > "$NPM_CALL_MARKER"\n',{mode:0o755});
    const environment={...process.env,...rcEnv,PATH:temp+path.delimiter+process.env.PATH,NPM_CALL_MARKER:marker};
    const script=path.resolve('scripts/release-prerelease.mjs');
    const invoke=change=>{
      fs.writeFileSync(path.join(temp,'release.json'),JSON.stringify({...report,...change}));
      return spawnSync(process.execPath,[script,'publish'],{cwd:temp,env:environment,encoding:'utf8'});
    };
    for(const change of [{channel:'alpha'},{dryRun:true},{commit:'b'.repeat(40)},{integrity:'sha512-YWJj'}]){
      const result=invoke(change);assert.notEqual(result.status,0);assert.equal(fs.existsSync(marker),false);
    }
    const result=invoke({});assert.equal(result.status,0,result.stderr);
    assert.deepEqual(fs.readFileSync(marker,'utf8').trim().split('\n'),['publish',report.filename,'--tag','rc','--access','public','--ignore-scripts','--registry','https://registry.npmjs.org/']);
  } finally {fs.rmSync(temp,{recursive:true,force:true});}
});

const stableEnv={...rcEnv,INPUT_VERSION:'1.0.0',INPUT_CHANNEL:'latest'};
test('stable requires canonical version and explicit matching latest channel',()=>{
 assert.equal(releaseChannel('1.0.0'),'latest');
 validateRequest(stableEnv);
 validatePackage({...pkg,version:'1.0.0',publishConfig:{tag:'latest',access:'public'}},'1.0.0','latest');
 for(const version of ['01.0.0','1.00.0','1.0.00','1.0.0+build','1.0.0\n'])assert.throws(()=>releaseChannel(version));
 assert.throws(()=>validateRequest({...stableEnv,INPUT_CHANNEL:'rc'}));
 assert.throws(()=>validateRequest({...stableEnv,INPUT_VERSION:'1.0.0-rc.1'}));
});
test('stable updates latest and preserves both prerelease tags',()=>{
 const report={...prepared,version:'1.0.0',channel:'latest',filename:'koyuki-1.0.0.tgz',previousTags:{latest:'0.1.0-alpha.0',alpha:'0.1.0-alpha.13',rc:'1.0.0-rc.1'}};
 validatePreparedRelease(report,stableEnv);
 const data={versions:{'1.0.0':{dist:{integrity:report.integrity}}},'dist-tags':{...report.previousTags,latest:'1.0.0'}};
 assert.equal(publishedMetadataReady(data,report),true);
 for(const tag of ['alpha','rc'])assert.throws(()=>publishedMetadataReady({...data,'dist-tags':{...data['dist-tags'],[tag]:'1.0.0'}},report));
});
