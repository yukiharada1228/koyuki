import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateRequest, validatePackage, successfulCheck, validatePack } from './release-alpha.mjs';

const sha = 'a'.repeat(40);
const env = { GITHUB_REPOSITORY: 'yukiharada1228/koyuki', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main',
  INPUT_COMMIT: sha, GITHUB_SHA: sha, INPUT_VERSION: '0.1.0-alpha.12', DRY_RUN: 'true' };
test('manual main release accepts the same full SHA and alpha version', () => {
  validateRequest(env); validateRequest({ ...env, DRY_RUN: 'false' });
});
for (const [field, value] of [['GITHUB_REPOSITORY', 'fork/koyuki'], ['GITHUB_EVENT_NAME', 'push'], ['GITHUB_REF', 'refs/heads/topic'],
  ['INPUT_COMMIT', 'a'.repeat(7)], ['INPUT_COMMIT', 'b'.repeat(40)], ['INPUT_VERSION', '0.1.0'], ['INPUT_VERSION', '0.1.0-beta.1'],
  ['INPUT_VERSION', '0.1.0-alpha.1\ncommand'], ['DRY_RUN', 'yes']]) {
  test(`rejects unsafe request: ${field}=${JSON.stringify(value)}`, () => assert.throws(() => validateRequest({ ...env, [field]: value })));
}
const pkg = { name: 'koyuki', version: env.INPUT_VERSION, repository: { url: 'git+https://github.com/yukiharada1228/koyuki.git' }, publishConfig: { tag: 'alpha', access: 'public' } };
test('package identity, version, alpha tag and public access must match', () => {
  validatePackage(pkg, env.INPUT_VERSION);
  for (const change of [{ name: 'other' }, { version: '0.1.0-alpha.13' }, { repository: { url: 'https://example.com' } },
    { publishConfig: { tag: 'latest', access: 'public' } }, { publishConfig: { tag: 'alpha', access: 'restricted' } }])
    assert.throws(() => validatePackage({ ...pkg, ...change }, env.INPUT_VERSION));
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
