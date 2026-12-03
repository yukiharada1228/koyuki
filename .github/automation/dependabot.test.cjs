const { test } = require('node:test');
const assert = require('node:assert/strict');
const { assess, reconcile, requiredChecks } = require('./dependabot.cjs');

function fixture() {
  return {
    enabled: true, protectedMain: true, repository: 'yukiharada1228/koyuki',
    pr: { state: 'open', draft: false, user: { login: 'dependabot[bot]' }, labels: [],
      base: { ref: 'main', sha: 'base' }, head: { sha: 'head', repo: { full_name: 'yukiharada1228/koyuki' } }, node_id: 'PR_test' },
    files: [{ filename: 'package.json', status: 'modified' }, { filename: 'package-lock.json', status: 'modified' }],
    commits: [{ author: { login: 'dependabot[bot]' }, commit: { verification: { verified: true } } }],
    before: { dependencies: { effect: '4.1.7' }, peerDependencies: { react: '^19.3.0' }, devDependencies: { marked: '18.3.0', react: '^19.3.1' } },
    after: { dependencies: { effect: '4.1.7' }, peerDependencies: { react: '^19.3.0' }, devDependencies: { marked: '18.4.0', react: '^19.3.1' } },
  };
}

test('stable development patch and minor updates may queue', () => {
  const f = fixture(); assert.equal(assess(f).eligible, true);
  f.after.devDependencies.marked = '18.3.1'; assert.equal(assess(f).eligible, true);
});

for (const [name, mutate] of [
  ['disabled', f => { f.enabled = false; }],
  ['unprotected main', f => { f.protectedMain = false; }],
  ['draft', f => { f.pr.draft = true; }],
  ['wrong base', f => { f.pr.base.ref = 'release'; }],
  ['foreign author', f => { f.pr.user.login = 'someone'; }],
  ['fork', f => { f.pr.head.repo.full_name = 'someone/koyuki'; }],
  ['opt out', f => { f.pr.labels = [{ name: 'no-automerge' }]; }],
  ['workflow changes', f => { f.files.push({ filename: '.github/workflows/publish.yml', status: 'modified' }); }],
  ['renamed file', f => { f.files[0].status = 'renamed'; }],
  ['unsigned commit', f => { f.commits[0].commit.verification.verified = false; }],
  ['human follow-up commit', f => { f.commits[0].author.login = 'someone'; }],
  ['runtime update', f => { f.after.dependencies.effect = '4.1.8'; }],
  ['npm script change', f => { f.after.scripts = { install: 'anything' }; }],
  ['peer update', f => { f.after.peerDependencies.react = '^19.4.0'; }],
  ['React compatibility update', f => { f.after.devDependencies.react = '^19.3.2'; }],
  ['major update', f => { f.after.devDependencies.marked = '19.0.0'; }],
  ['prerelease', f => { f.after.devDependencies.marked = '18.4.0-beta.1'; }],
  ['tag', f => { f.after.devDependencies.marked = 'latest'; }],
  ['requirement style change', f => { f.after.devDependencies.marked = '^18.4.0'; }],
  ['downgrade', f => { f.after.devDependencies.marked = '18.2.9'; }],
  ['dependency addition', f => { f.after.devDependencies.new = '1.0.0'; }],
  ['lockfile only', f => { f.after = structuredClone(f.before); }],
  ['zero major minor transition', f => { f.before.devDependencies.marked = '0.3.0'; f.after.devDependencies.marked = '0.4.0'; }],
]) test(`manual review: ${name}`, () => {
  const f = fixture(); mutate(f); assert.equal(assess(f).eligible, false);
});

function client(f, current = f.pr) {
  const mutations = [];
  return { mutations, github: {
    rest: { pulls: {
      get: async () => ({ data: current }), listFiles: 'files', listCommits: 'commits',
    }, repos: {
      getBranch: async () => ({ data: { protected: f.protectedMain, protection: { required_status_checks: {
        enforcement_level: 'everyone', checks: requiredChecks.map(([context, app_id]) => ({ context, app_id })),
      } } } }),
      getContent: async ({ ref }) => ({ data: { type: 'file', encoding: 'base64', content: Buffer.from(JSON.stringify(ref === 'base' ? f.before : f.after)).toString('base64') } }),
    } },
    paginate: async kind => kind === 'files' ? f.files : f.commits,
    request: async () => ({ data: [{ type: 'code_scanning', parameters: { code_scanning_tools: [
      { tool: 'CodeQL', security_alerts_threshold: 'medium_or_higher', alerts_threshold: 'errors' },
    ] } }] }),
    graphql: async (query, variables) => mutations.push({ query, variables }),
  } };
}

test('eligible update enables native auto-merge, not direct merge or approval', async () => {
  const f = fixture(), c = client(f);
  await reconcile({ github: c.github, context: { repo: { owner: 'yukiharada1228', repo: 'koyuki' }, payload: { pull_request: { number: 1 } } }, core: { info() {} }, enabled: true });
  assert.equal(c.mutations.length, 1);
  assert.match(c.mutations[0].query, /enablePullRequestAutoMerge/);
});

test('opt out disables a previous native auto-merge request', async () => {
  const f = fixture(); f.pr.auto_merge = {}; f.pr.labels = [{ name: 'no-automerge' }]; const c = client(f);
  await reconcile({ github: c.github, context: { repo: { owner: 'yukiharada1228', repo: 'koyuki' }, payload: { pull_request: { number: 1 } } }, core: { info() {} }, enabled: true });
  assert.match(c.mutations[0].query, /disablePullRequestAutoMerge/);
});

test('closed PRs with historical auto-merge metadata do not read policy or mutate', async () => {
  const f = fixture(); f.pr.state = 'closed'; f.pr.auto_merge = {}; const c = client(f);
  c.github.paginate = async () => { assert.fail('closed PR must stop before policy reads'); };
  await reconcile({ github: c.github, context: { repo: { owner: 'yukiharada1228', repo: 'koyuki' }, payload: { pull_request: { number: 1 } } }, core: { info() {} }, enabled: true });
  assert.deepEqual(c.mutations, []);
});

test('a PR closed during authorization does not enable or disable auto-merge', async () => {
  for (const eligible of [true, false]) {
    const f = fixture(); f.pr.auto_merge = {};
    if (!eligible) f.pr.labels = [{ name: 'no-automerge' }];
    const c = client(f); let calls = 0;
    c.github.rest.pulls.get = async () => ({ data: ++calls === 1 ? f.pr : { ...f.pr, state: 'closed' } });
    await reconcile({ github: c.github, context: { repo: { owner: 'yukiharada1228', repo: 'koyuki' }, payload: { pull_request: { number: 1 } } }, core: { info() {} }, enabled: true });
    assert.equal(calls, 2); assert.deepEqual(c.mutations, []);
  }
});

test('head changed while policy was checked: no merge authorization', async () => {
  const f = fixture(), c = client(f); let calls = 0;
  c.github.rest.pulls.get = async () => ({ data: ++calls === 1 ? f.pr : { ...f.pr, head: { ...f.pr.head, sha: 'different' } } });
  await assert.rejects(reconcile({ github: c.github, context: { repo: { owner: 'yukiharada1228', repo: 'koyuki' }, payload: { pull_request: { number: 1 } } }, core: { info() {} }, enabled: true }), /changed/);
  assert.equal(c.mutations.length, 0);
});

test('a protected branch without the required GitHub checks cannot authorize auto-merge', async () => {
  const f = fixture(), c = client(f);
  c.github.rest.repos.getBranch = async () => ({ data: { protected: true, protection: { required_status_checks: { enforcement_level: 'everyone', checks: [] } } } });
  await reconcile({ github: c.github, context: { repo: { owner: 'yukiharada1228', repo: 'koyuki' }, payload: { pull_request: { number: 1 } } }, core: { info() {} }, enabled: true });
  assert.equal(c.mutations.length, 0);
});

test('missing code-scanning rules block auto-merge even when scanner jobs are required', async () => {
  const f = fixture(), c = client(f); c.github.request = async () => ({ data: [] });
  await reconcile({ github: c.github, context: { repo: { owner: 'yukiharada1228', repo: 'koyuki' }, payload: { pull_request: { number: 1 } } }, core: { info() {} }, enabled: true });
  assert.equal(c.mutations.length, 0);
});
