const assert = require('node:assert/strict');
const fs = require('node:fs');
const repository = 'yukiharada1228/koyuki';
const readPackage = () => JSON.parse(fs.readFileSync('package.json', 'utf8'));

async function releasePlan({ github, context, registryFetch = fetch, packageRead = readPackage }) {
  assert.equal(`${context.repo.owner}/${context.repo.repo}`, repository);
  assert.equal(context.ref, 'refs/heads/main');
  const { data: main } = await github.rest.repos.getBranch({ ...context.repo, branch: 'main' });
  if (main.commit.sha !== context.sha) return { ready: false, unpublished: false };
  const { data: runs } = await github.rest.actions.listWorkflowRuns({ ...context.repo, workflow_id: 'checks.yml', head_sha: context.sha, event: 'push', per_page: 100 });
  assert(runs.workflow_runs.some(run => run.head_sha === context.sha && run.head_branch === 'main' && run.event === 'push' && run.path === '.github/workflows/checks.yml' && run.status === 'completed' && run.conclusion === 'success'), 'Current main requires successful push Checks');
  const pkg = packageRead();
  assert.equal(pkg.name, 'koyuki');
  assert.match(pkg.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  assert.equal(pkg.publishConfig.tag, 'latest');
  const response = await registryFetch('https://registry.npmjs.org/koyuki');
  assert(response.ok, `Registry unavailable: ${response.status}`);
  const data = await response.json();
  assert(data.versions && data['dist-tags'], 'Malformed registry metadata');
  const published = Object.hasOwn(data.versions, pkg.version);
  if (published) assert.equal(data['dist-tags'].latest, pkg.version, 'Current version must match npm latest');
  return { ready: true, unpublished: !published, version: pkg.version };
}

async function publishRelease({ github, context, registryFetch = fetch, packageRead = readPackage }) {
  const plan = await releasePlan({ github, context, registryFetch, packageRead });
  if (!plan.unpublished) return;
  const { data: release } = await github.rest.repos.getReleaseByTag({ ...context.repo, tag: `v${plan.version}` });
  assert(!release.draft && !release.prerelease, 'Require a stable GitHub Release');
  const { data: tag } = await github.rest.git.getRef({ ...context.repo, ref: `tags/v${plan.version}` });
  let object = tag.object;
  if (object.type === 'tag') ({ data: { object } } = await github.rest.git.getTag({ ...context.repo, tag_sha: object.sha }));
  assert.equal(object.type, 'commit');
  assert.equal(object.sha, context.sha, 'Release tag must match current main');
  await github.rest.actions.createWorkflowDispatch({ ...context.repo, workflow_id: 'publish.yml', ref: 'main', inputs: { commit: context.sha, version: plan.version, channel: 'latest', dry_run: 'false' } });
}
module.exports = { releasePlan, publishRelease };
