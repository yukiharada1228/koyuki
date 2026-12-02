# 0.1.0-alpha.13

This candidate fixes operation type variance. Numeric inputs cannot be widened to unknown through an alias, and unknown outputs cannot be narrowed to a promised concrete output. Keep the original declaration or an alias with the same input/output types. Runtime identity, stable names, persistence and replay contracts are unchanged. This is a type compatibility tightening; code relying on unsafe assignments must migrate.

The release uses the existing GitHub OIDC workflow after same-commit Checks and a dry run. Only alpha is updated; latest remains unchanged. Publication is verified by registry integrity and by running the public tarball through the same consumer fixtures.

Public-package verification (after publication):

```sh
KOYUKI_PACKAGE_SPEC=koyuki@0.1.0-alpha.13 node scripts/test-react-server-package.mjs
KOYUKI_PACKAGE_SPEC=koyuki@0.1.0-alpha.13 node scripts/test-booking-alpha11-study.mjs
KOYUKI_PACKAGE_SPEC=koyuki@0.1.0-alpha.13 node scripts/test-react-workers-package.mjs
```

The optional package spec makes npm pack download the registry tarball instead of packing the checkout. The fixtures still install the archive in an isolated project and retain their existing expectations: React 19.3.0/19.3.1 with TypeScript 6/7, generated declaration clients, development/production execution; booking/CAS/receipt/outbox/refund restart contracts and browser bundle execution; Workers-only types and local workerd/D1. Passing checkout tests alone does not prove public-package success.

Evidence and release run identifiers are retained under artifacts/release-alpha13/. This is an alpha, not promotion to 1.0.0. See [stable release gates](stable-release.md).
