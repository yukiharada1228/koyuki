# 0.1.0-alpha.12

This release updates delivery and documentation; the runtime and public business APIs are unchanged from alpha.11.

- Publish through the manually dispatched GitHub OIDC workflow, after successful same-commit Checks. Only the `alpha` tag is updated; `latest` stays unchanged.
- README installs `koyuki@alpha` and describes the capture/replay functionality shipped in alpha.11.
- Candidate consumer validation uses the packed version rather than assuming alpha.11. The frozen alpha.10 study remains unchanged.
- The public README smoke test installs the current `alpha` package.

See [OIDC publishing](oidc-publishing.md) for release identity, artifact integrity, provenance, propagation delays and failure handling. A successful dry run alone does not verify npm OIDC authorization; the actual publish workflow and public-package validation provide that evidence.

No domain model, persistence, replay, notification or cancellation contract changes are introduced here.
