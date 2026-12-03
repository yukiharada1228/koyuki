const { isDeepStrictEqual } = require('node:util');

const reviewed = new Set(['react', 'react-dom', 'react-reconciler', '@types/react', '@types/react-dom', '@types/react-reconciler']);
const approvedFiles = new Set(['package.json', 'package-lock.json']);
const requiredChecks = [['current', 15368], ['CodeQL (javascript-typescript)', 15368], ['CodeQL (actions)', 15368], ['Dependency Review', 15368]];

// Only ordinary stable semver requirements. Unknown syntax fails closed.
function version(spec) {
  const match = /^(?:\^|~)?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(spec);
  return match && match.slice(1).map(Number);
}

function assess({ pr, files, commits, before, after, repository, enabled, protectedMain }) {
  const reject = reason => ({ eligible: false, reason });
  if (!enabled) return reject('Automation disabled');
  if (!protectedMain) return reject('main protection is required');
  if (pr.state !== 'open' || pr.draft || pr.base.ref !== 'main') return reject('Not a ready PR to main');
  if (pr.user.login !== 'dependabot[bot]' || pr.head.repo?.full_name !== repository) return reject('Untrusted origin');
  if (pr.labels.some(label => label.name === 'no-automerge')) return reject('no-automerge label');
  if (!files.length || files.some(file => !approvedFiles.has(file.filename) || file.status !== 'modified')) return reject('Only root npm manifests may change');
  if (!commits.length || commits.some(commit => commit.author?.login !== 'dependabot[bot]' || !commit.commit.verification.verified)) return reject('Every commit must be signed by Dependabot');
  const { devDependencies: oldDev, ...oldRest } = before;
  const { devDependencies: newDev, ...newRest } = after;
  if (!isDeepStrictEqual(oldRest, newRest)) return reject('Runtime, peer or package metadata changed');
  if (!oldDev || !newDev || !isDeepStrictEqual(Object.keys(oldDev).sort(), Object.keys(newDev).sort())) return reject('Dependency additions/removals need review');
  const changed = Object.keys(oldDev).filter(name => oldDev[name] !== newDev[name]);
  if (!changed.length) return reject('Lockfile-only updates need review');
  for (const name of changed) {
    if (reviewed.has(name) || before.dependencies?.[name] || before.peerDependencies?.[name]) return reject(`${name} needs compatibility review`);
    const a = version(oldDev[name]), b = version(newDev[name]);
    if (!a || !b || a[0] !== b[0] || (a[0] === 0 && a[1] !== b[1]) ||
        (a[0] === b[0] && a[1] === b[1] && a[2] >= b[2]) || a[1] > b[1]) return reject(`${name} is not an ordinary stable patch/minor upgrade`);
    if ((oldDev[name].match(/^[~^]/)?.[0] || '') !== (newDev[name].match(/^[~^]/)?.[0] || '')) return reject('Requirement style changes need review');
  }
  return { eligible: true, reason: `Development patch/minor: ${changed.join(', ')}` };
}

async function reconcile({ github, context, core, enabled }) {
  const repo = context.repo, pull_number = context.payload.pull_request.number;
  const { data: pr } = await github.rest.pulls.get({ ...repo, pull_number });
  // Merged PRs can retain historical auto_merge metadata. They cannot be
  // authorized or have that historical request disabled through GraphQL.
  if (pr.state !== 'open') { core.info('PR is closed; no authorization changes'); return; }
  const files = await github.paginate(github.rest.pulls.listFiles, { ...repo, pull_number, per_page: 100 });
  const commits = await github.paginate(github.rest.pulls.listCommits, { ...repo, pull_number, per_page: 100 });
  const { data: branch } = await github.rest.repos.getBranch({ ...repo, branch: 'main' });
  const { data: rules } = await github.request('GET /repos/{owner}/{repo}/rules/branches/{branch}', { ...repo, branch: 'main' });
  async function manifest(ref) {
    const { data } = await github.rest.repos.getContent({ ...repo, path: 'package.json', ref });
    if (data.type !== 'file' || data.encoding !== 'base64') throw new Error('Expected a file');
    return JSON.parse(Buffer.from(data.content, 'base64').toString('utf8'));
  }
  const [before, after] = await Promise.all([manifest(pr.base.sha), manifest(pr.head.sha)]);
  const protection = branch.protection?.required_status_checks;
  const scanGate = rules.some(rule => rule.type === 'code_scanning' && rule.parameters.code_scanning_tools.some(tool =>
    tool.tool === 'CodeQL' && ['medium_or_higher', 'all'].includes(tool.security_alerts_threshold) &&
    ['errors', 'errors_and_warnings', 'all'].includes(tool.alerts_threshold)));
  const protectedMain = branch.protected && protection?.enforcement_level === 'everyone' &&
    requiredChecks.every(([context, app]) => protection.checks?.some(check => check.context === context && check.app_id === app)) && scanGate;
  const decision = assess({ pr, files, commits, before, after, repository: `${repo.owner}/${repo.repo}`, enabled, protectedMain });
  core.info(decision.reason);
  // Re-fetch to avoid authorizing a different head from the one just inspected.
  const { data: current } = await github.rest.pulls.get({ ...repo, pull_number });
  if (current.state !== 'open') { core.info('PR closed during authorization; no changes'); return; }
  if (current.head.sha !== pr.head.sha || current.base.sha !== pr.base.sha ||
      current.draft !== pr.draft || !isDeepStrictEqual(current.labels, pr.labels)) throw new Error('PR changed during authorization; retry');
  if (!decision.eligible) {
    if (current.auto_merge) await github.graphql('mutation($id: ID!) { disablePullRequestAutoMerge(input: {pullRequestId: $id}) { pullRequest { number } } }', { id: pr.node_id });
    return;
  }
  if (!current.auto_merge) await github.graphql('mutation($id: ID!) { enablePullRequestAutoMerge(input: {pullRequestId: $id, mergeMethod: SQUASH}) { pullRequest { number } } }', { id: pr.node_id });
  // GitHub enforces required checks and current-main integration; no admin bypass.
}

module.exports = { assess, reconcile, requiredChecks };
