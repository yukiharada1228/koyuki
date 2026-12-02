# npm releases with GitHub OIDC

Koyuki uses the manually dispatched **Publish release** workflow. Choose `alpha`, `rc`, or `latest` explicitly. The canonical version, workflow channel and package.json publishConfig.tag must agree. A stable version requires explicit `latest`; prereleases cannot use latest. Beta, mismatches and noncanonical versions are rejected. The workflow never bumps a version.

## Trust configuration

- Package: koyuki
- Provider: GitHub Actions, GitHub-hosted runner
- Repository: yukiharada1228/koyuki
- Workflow filename: publish.yml (unchanged when RC support was added)
- Environment: npm, restricted to main
- Allowed action: direct npm publish

Only the publisher job receives id-token: write. Preparation has read-only repository/Actions permissions. Actions are pinned, release jobs use no package-manager cache, and no long-lived npm token is passed. Node 26 supplies the npm CLI. [npm's official trusted publishing guide](https://docs.npmjs.com/trusted-publishers/) describes supported providers and CLI prerequisites.

The initial trusted publisher has already completed real alpha publication. Changing the workflow display name, channel input or artifact name does not change the configured workflow filename. Dry runs still do not exercise OIDC publication; a successful real RC publish is recorded separately.

## Channel policy

| Channel | Example version | Updated npm tag | Must remain unchanged |
| --- | --- | --- | --- |
| alpha | 0.1.0-alpha.14 | alpha | rc, latest |
| rc | 1.0.0-rc.1 | rc | alpha, latest |
| latest | 1.0.0 | latest | alpha, rc |

The explicit npm tag is taken from the validated release artifact, not inferred from SemVer ordering. See [npm dist-tag](https://docs.npmjs.com/cli/v11/commands/npm-dist-tag/). All channels share one concurrency group and do not cancel a release in progress. Only an explicitly selected stable version/channel updates latest. Alpha and RC publication continue to preserve latest.

## Release steps

1. Update version and lockfile, set publishConfig.tag to the corresponding channel, and prepare release notes, supported environments and migration instructions.
2. Commit and push to main. Wait for push **Checks** on that exact SHA to succeed.
3. Dispatch publish.yml on main with full commit SHA, exact version, matching channel and dry_run=true.
4. Preparation validates repository/branch/SHA, same-commit Checks, package identity and archive contents. It uploads prerelease-release and skips publication.
5. Dispatch the same main SHA/version/channel with dry_run=false. Already-published versions are rejected. Preparation builds an artifact; the publisher downloads that artifact and verifies SHA/version/channel/dry-run status and archive SHA-512 before invoking npm.
6. Verify registry metadata, the selected channel, unchanged other channel/latest, downloaded tarball integrity, provenance and isolated public-package consumers.

```sh
gh workflow run publish.yml --ref main \
  -f commit=FULL_MAIN_COMMIT_SHA \
  -f version=1.0.0-rc.1 \
  -f channel=rc \
  -f dry_run=true
```

If main advances between dispatches, validate its new commit first. Requested SHA, checked-out SHA and workflow SHA must match; an older successful run is not a substitute. The same-commit check reads the latest 100 workflow runs without search-index filters, then validates exact SHA/main/push/completed-success/Checks locally. An absent match fails closed.

## Validation and recovery

`node --test scripts/release-prerelease.test.mjs` verifies all three channels, wrong SHA/branch/version/tag, unsafe archive names and files, artifact identity, content hash, unchanged other tags and the actual arguments passed to an isolated fake npm publisher. No real publish occurs in that test. Checks runs this policy suite.

Registry/CDN propagation may delay metadata. A failed verification does not imply publication failed. Inspect exact registry version, tags and workflow before retrying; never increment or republish just because observation timed out. Preserve the prepared artifact and report. An expired/mismatched Trusted Publisher must be diagnosed separately; do not add a long-lived token as a silent fallback.

Historical alpha evidence remains under artifacts/oidc-setup/ and artifacts/release-alpha13/. RC evidence is under artifacts/release-rc1/. These local ignored artifacts contain validation records, not bearer tokens, and are not shipped in the package.
