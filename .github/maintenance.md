# Repository maintenance

Reference: [VideoQ](https://github.com/videoq-jp/videoq/tree/232f980140641bc7bb25b5b32b5313078777e2e9/.github),
reviewed on 2026-12-03. We reuse its separation of PR validation, dependency
authorization, security scanning, and publication. Deployment, Terraform, GPU,
runtime-generation and AI repair controllers do not apply to this npm library.

## Updates and checks

| Mechanism | Scope |
| --- | --- |
| Dependabot, Monday 09:00 JST | Root npm manifest/lockfile and SHA-pinned Actions |
| CodeQL | JavaScript/TypeScript and Actions; main, PRs, weekly and manual |
| Dependency Review | New moderate-or-higher known vulnerabilities in PR dependency changes |
| Checks | Existing full test/package/Workers/docs suite plus automation policy tests |
| Repository security settings | Dependabot alerts/security updates, secret scanning/push protection, private vulnerability reports |

Root npm updates have a seven-day cooldown for ordinary version updates. React,
its renderer, and type packages are grouped for compatibility review. Security
updates are grouped separately. Versioned study consumers are fixed acceptance
baselines, not independently floating applications; do not automatically bump
their Koyuki pins. `examples/react-server-bookings` uses the local package and its
separate development tools remain manually maintained.

## Auto-merge

Native GitHub auto-merge is enabled only for signed, same-repository Dependabot
PRs to main, changing **only** the root npm manifests, with stable patch/minor
changes to existing development dependencies. All other package fields must stay
identical. React/renderer/types, runtime/peer dependencies, majors, prereleases,
0.x minor transitions, additions/removals, tag requirements, lockfile-only and
Actions updates require human review. `latest` tool pins are not automatically
converted into a version policy. Transitive lockfile updates still run the full CI.

The write-capable `pull_request_target` workflow reads policy from main and PR
data from GitHub APIs. It never installs, imports or executes PR code. Every
commit must retain Dependabot authorship and a verified signature. Head changes
during authorization fail closed. It enables native squash auto-merge; it does
not directly merge, bypass required checks, or submit an approval.

main requires a PR, current-branch checks (`current`, both CodeQL jobs and
`Dependency Review`), resolved conversations, and blocks deletion/force pushes.
An active native code-scanning ruleset additionally requires CodeQL results and
blocks medium-or-higher security alerts and error-level alerts. Scanner-job
success alone is not treated as proof that the reported findings are acceptable.
Auto-merge authorization verifies both this ruleset and the required check names
and GitHub App IDs, rather than just a protected-branch flag.
No mandatory approval count is configured for this single-maintainer repository.
No actor bypasses these rules. Auto-merge authorization is not a security review
of the package's upstream source.

Stop one PR with the `no-automerge` label. Set repository variable
`DEPENDABOT_AUTOMERGE_ENABLED=false` to stop new authorizations; **also cancel any
already enabled auto-merges** in GitHub. A variable change alone emits no PR
event. Unsetting the variable also fails closed.

## Publication and recovery

### Actions event policy

GitHub blocks `pull_request_target` by default in public repositories from
December 2, 2026. The repository Actions policy **Allow reviewed Dependabot
controller event** (ID 21413) explicitly allows that event only for
`.github/workflows/dependabot-automerge.yml`. Other workflows retain the default
protection. This is repository configuration, not a policy committed in YAML.
Check it with `gh api repos/yukiharada1228/koyuki/actions/policies`.

The controller still checks the Dependabot author and same-repository origin,
loads policy code only from main, and leaves merge/check/security enforcement to
GitHub. Closed PRs are ignored, including those with historical auto-merge
metadata. A successful controller startup is separate from authorizing an
eligible update and from its eventual merge.

Verification on December 4, 2026: real Dependabot [PR #31](https://github.com/yukiharada1228/koyuki/pull/31)
updated the development-only parser from 8.1.3 to 8.1.5. The signed bot head
`0140c1a9cc46373a73578157f9c7c642d4ca2caa` was authorized by
[controller run 47272473798](https://github.com/yukiharada1228/koyuki/actions/runs/47272473798).
GitHub recorded `github-actions[bot]` enabling squash auto-merge at
`2026-12-04T05:15:21Z`; required Checks, both CodeQL jobs and Dependency Review
passed before the native merge at `2026-12-04T05:20:12Z` (merge `f5803f3`).
A maintainer-approved parser-only cooldown exception enabled this verification;
the exception and temporary version ignore were removed afterward. The normal
seven-day policy, branch protection and CodeQL findings gate remain in force.
This proves one real eligible patch authorization, not every future dependency's
compatibility; minor/major and other exclusions also retain policy tests.

See [GitHub's execution policy guide](https://docs.github.com/en/actions/how-tos/administer/control-workflow-execution).
If the repository is recreated, restore this narrowly scoped policy; do not
disable event protections across every workflow or add a long-lived token.

The existing manual npm OIDC workflow and its npm environment are unchanged.
The optional Release Please controller and setup requirements are documented in
[Release operations](releases.md).
Dependency PRs never publish packages or receive npm credentials. Publication
still requires an exact current-main SHA and a successful **push** Checks run
for that SHA. GitHub-token-generated events can suppress subsequent workflows;
if a bot merge has no push Checks run, do not weaken this release gate. Make the
next reviewed release commit through the normal maintainer-driven PR merge and
verify its push Checks before dispatching publication.

Failed scans/checks block merge; fix or review the update rather than bypassing
checks. A configuration-only change does not release a new npm version. GitHub's
Dependabot service owns discovery/PR creation; there is no custom package crawler,
polling queue or privileged AI repair worker.

## Local validation

```sh
node --test .github/automation/*.test.cjs
actionlint .github/workflows/*.yml
npm run check
git diff --check
```

External settings are not encoded by YAML: repository auto-merge/branch deletion,
main protection, the CodeQL ruleset, Dependabot security settings and the enable variable must also
be configured through GitHub. The implementation report records their state.

Initial installation: the legacy `CodeQL` check (GitHub Advanced Security App)
stayed queued even after both uploaded analyses completed with zero findings.
The bootstrap PR passed all four executable checks before merging. Dependency
auto-merge stayed disabled until main's baseline analysis and the native
code-scanning rule were established; an indefinitely queued legacy check is not
used as a substitute for the native findings gate.

Official references:
- https://docs.github.com/en/code-security/tutorials/secure-your-dependencies/automate-dependabot-with-actions
- https://docs.github.com/en/code-security/how-tos/find-and-fix-code-vulnerabilities/configure-code-scanning/configuring-advanced-setup-for-code-scanning
- https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow
