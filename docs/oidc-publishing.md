# npm alpha releases with GitHub OIDC

Koyuki uses a manually started `Publish alpha` workflow. GitHub supplies a short-lived OIDC identity to npm; no npm publishing token or npm password is stored in GitHub secrets. This workflow only publishes the `alpha` tag. It never changes `latest` or bumps a version automatically.

## Configuration

The npm Trusted Publisher must match all of:

- Package: `koyuki`
- Provider: GitHub Actions (GitHub-hosted runner)
- Repository: `yukiharada1228/koyuki`
- Workflow filename: `publish.yml` (not the full path)
- Environment: `npm`
- Allowed action: direct `npm publish`

The GitHub `npm` environment allows deployment only from the `main` branch. The publisher job alone receives `id-token: write`. The preparation job has read-only repository/Actions access, and the release jobs use no package-manager cache. Actions are pinned to commits. Node 26 supplies a compatible npm CLI; npm trusted publishing requires npm >=11.5.1 and Node >=22.14.0.

Official reference: [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/).

Initial registration or changes to npm account settings may require a one-time passkey confirmation. Subsequent direct publishes through the registered workflow do not require an interactive npm login. A new trusted publisher must complete its first successful publish within **2 days**; otherwise npm expires it. A dry run does not satisfy that requirement. Do not claim OIDC publication has been tested until a real new version is published through it.

## Start a release

1. Update the package version and lockfile in a normal reviewed commit. Use an alpha version, such as `0.1.0-alpha.12`. Update README/release notes to reflect what is actually published.
2. Push to `main` and wait for **Checks** to succeed on that exact commit.
3. Open GitHub Actions → **Publish alpha** → **Run workflow**. Keep the branch at `main`; enter its full 40-character commit SHA and exact package version.
4. Leave `dry_run` enabled first. Preparation validates the request, successful same-SHA push Checks, package identity and archive contents. It builds and uploads an `alpha-release` artifact, and skips the publisher job.
5. To publish, manually dispatch again for the same current-main SHA/version with `dry_run` disabled. An already-published version is rejected. Preparation builds once; the publisher consumes that run's immutable artifact and executes `npm publish ... --tag alpha --access public` using OIDC.

The requested SHA must equal the workflow run's SHA. This deliberately prevents running a current workflow while claiming provenance for an older package commit. If main advances between dispatches, validate the new current-main commit instead. Releases are serialized; an in-progress release is not canceled by another dispatch.

CLI equivalent (replace the placeholders; this is a dry run):

```sh
gh workflow run publish.yml --ref main \
  -f commit=FULL_MAIN_COMMIT_SHA \
  -f version=0.1.0-alpha.12 \
  -f dry_run=true
```

## Verification and failures

The workflow verifies the published metadata and downloaded tarball's SHA-512 against the prepared artifact, checks `alpha`, and confirms that the prior `latest` value remains unchanged. npm also generates provenance for supported public GitHub OIDC publishes automatically.

Registry/CDN propagation can delay verification. A failed verification does not prove that publishing failed: inspect the package/version before retrying. Never increment or republish just because a verification step timed out. An expired trusted publisher must be recreated; repository/workflow/environment mismatches can cause authentication failures.

`node --test scripts/release-alpha.test.mjs` checks the release policy, including wrong SHA, non-main dispatch, missing/failed CI, non-alpha versions, wrong package identity and unexpected archive files. `Checks` runs this test. Dry-run success verifies preparation and the publish-job skip, but does not exercise the OIDC token exchange or actual publish authorization.

Current setup evidence is retained locally under `artifacts/oidc-setup/`. No new package version is published as part of configuring or dry-running this workflow.

Checks lookup reads the latest 100 workflow runs without search-index filters, then verifies exact SHA, main branch, push event, completed success and Checks workflow locally. This avoids freshly completed runs being omitted by GitHub search filters. If no exact match is present, preparation fails closed; an older successful commit never substitutes.
