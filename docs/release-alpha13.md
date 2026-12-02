# 0.1.0-alpha.13

This release fixes operation type variance. Numeric inputs cannot be widened to unknown through an alias, and unknown outputs cannot be narrowed to a promised concrete output. Keep the original declaration or an alias with the same input/output types. Runtime identity, stable names, persistence and replay contracts are unchanged. This is a type compatibility tightening; code relying on unsafe assignments must migrate.

The release uses the existing GitHub OIDC workflow after same-commit Checks and a dry run. Only alpha is updated; latest remains unchanged. Publication is verified by registry integrity and by running the public tarball through the same consumer fixtures.

Public-package verification (after publication):

```sh
KOYUKI_PACKAGE_SPEC=koyuki@0.1.0-alpha.13 node scripts/test-react-server-package.mjs
KOYUKI_PACKAGE_SPEC=koyuki@0.1.0-alpha.13 node scripts/test-booking-alpha11-study.mjs
KOYUKI_PACKAGE_SPEC=koyuki@0.1.0-alpha.13 node scripts/test-react-workers-package.mjs
```

The optional package spec makes npm pack download the registry tarball instead of packing the checkout. The fixtures still install the archive in an isolated project and retain their existing expectations: React 19.3.0/19.3.1 with TypeScript 6/7, generated declaration clients, development/production execution; booking/CAS/receipt/outbox/refund restart contracts and browser bundle execution; Workers-only types and local workerd/D1. Passing checkout tests alone does not prove public-package success.

Evidence and release run identifiers are retained under artifacts/release-alpha13/. This is an alpha, not promotion to 1.0.0. See [stable release gates](stable-release.md).

## Publication and public-package results

Published as `koyuki@0.1.0-alpha.13` on 2026-12-03 JST from commit `338387364f1fd49d32b69d24a6e20563431cffb9`.

- [Same-commit Checks](https://github.com/yukiharada1228/koyuki/actions/runs/46929508168): success, including 642 runtime tests and documentation browser regression.
- [Successful dry run](https://github.com/yukiharada1228/koyuki/actions/runs/46930360711).
- [OIDC publish and integrity verification](https://github.com/yukiharada1228/koyuki/actions/runs/46930459698): success. Registry tarball SHA-512 matches the prepared artifact; npm provenance is available. Alpha is alpha.13; latest remains alpha.0.
- Registry tarball consumer: React 19.3.0/19.3.1 x TypeScript 6.0.3/7.0.2 x development/production, all 8 executions passed. Generated declaration clients retain input/output constraints. The alpha.12 negative control fails on the two unsafe aliases, as expected.
- Registry booking consumer: 29 contracts per TypeScript/development/production configuration, generated declaration clients and browser bundle execution passed, including refund process termination/restart recovery.
- Registry Workers consumer: TypeScript 6/7 with Workers-only types, generated declarations and local workerd/D1 in development/production passed. This is local Workers validation, not production deployment.

The first dry run stopped because GitHub's filtered search omitted newly completed successful Checks. The release lookup now reads the latest 100 workflow runs and retains exact SHA/main/push/completed-success/workflow checks; absent matches still fail closed. Its 14 policy tests pass. No CI acceptance condition was relaxed.

Local evidence: `artifacts/release-alpha13/public-integrity.json`, `public-react.log`, `public-booking.log`, `public-workers.log`, release artifacts and `attestations.json`. Preserved independent consumers: `artifacts/booking-alpha11-consumer-iaUy7J/consumer` and `artifacts/react-workers-package-siljZI`. These local artifacts are not part of the npm package or a fresh clone. The post-publication documentation commit is separate from the published source commit.

This completes the corrected-alpha public-package gate. It does not claim third-party production validation, universal runtime support, or publication of 1.0.0.
