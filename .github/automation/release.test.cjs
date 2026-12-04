const { test } = require('node:test');
const assert = require('node:assert/strict');
const { releasePlan, publishRelease } = require('./release.cjs');
const sha = 'a'.repeat(40);
const version = '1.0.0';
const context = { repo: { owner: 'yukiharada1228', repo: 'koyuki' }, ref: 'refs/heads/main', sha };
function fixture({ published = true, run = {}, tag = sha, registryStatus = 200 } = {}) {
  const calls = [];
  const github = { rest: {
    repos: {
      getBranch: async () => ({ data: { commit: { sha } } }),
      getReleaseByTag: async () => ({ data: { draft: false, prerelease: false } }),
    },
    git: { getRef: async () => ({ data: { object: { type: 'commit', sha: tag } } }) },
    actions: {
      listWorkflowRuns: async () => ({ data: { workflow_runs: [{ head_sha: sha, head_branch: 'main', event: 'push', path: '.github/workflows/checks.yml', status: 'completed', conclusion: 'success', ...run }] } }),
      createWorkflowDispatch: async request => calls.push(request),
    },
  } };
  const registryFetch = async () => ({ ok: registryStatus === 200, status: registryStatus, json: async () => ({ versions: published ? { [version]: {} } : {}, 'dist-tags': { latest: published ? version : '0.0.0' } }) });
  return { github, context, registryFetch, calls, packageRead: () => ({ name: 'koyuki', version, publishConfig: { tag: 'latest' } }) };
}
test('published baseline permits release PR preparation without republishing', async () => {
  const f = fixture();
  assert.deepEqual(await releasePlan(f), { ready: true, unpublished: false, version });
  await publishRelease(f); assert.equal(f.calls.length, 0);
});
test('unpublished current main requires release and matching tag before OIDC dispatch', async () => {
  const f = fixture({ published: false });
  await publishRelease(f);
  assert.deepEqual(f.calls[0].inputs, { commit: sha, version, channel: 'latest', dry_run: 'false' });
  const wrong = fixture({ published: false, tag: 'b'.repeat(40) });
  await assert.rejects(publishRelease(wrong)); assert.equal(wrong.calls.length, 0);
});
test('untrusted, stale, failed CI and registry outages do not publish', async () => {
  const f = fixture();
  await assert.rejects(releasePlan({ ...f, context: { ...context, repo: { owner: 'fork', repo: 'koyuki' } } }));
  await assert.rejects(releasePlan({ ...f, context: { ...context, ref: 'refs/heads/topic' } }));
  assert.equal((await releasePlan({ ...f, context: { ...context, sha: 'b'.repeat(40) } })).ready, false);
  for (const run of [{ conclusion: 'failure' }, { event: 'pull_request' }, { head_sha: 'b'.repeat(40) }, { status: 'in_progress' }])
    await assert.rejects(releasePlan(fixture({ run })));
  await assert.rejects(releasePlan(fixture({ registryStatus: 503 })));
});

test('automatic controller refuses prereleases without restricting manual publisher tests', async () => {
  const f = fixture();
  await assert.rejects(releasePlan({ ...f, packageRead: () => ({ ...f.packageRead(), version: '1.1.0-alpha.1' }) }));
});
