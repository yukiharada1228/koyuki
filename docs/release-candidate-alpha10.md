# alpha.10 publication candidate

This is a local, unpublished candidate. No commit, push, npm publication or deployment is authorized by this preparation. Remote GitHub CI cannot validate an unpushed worktree; local equivalents are recorded separately.

## Public fonts

Body and headings now use unmodified Figtree variable TTF, pinned to Google Fonts commit a60a77e14f28abd4ef243a1b5dfc48df0cec5205, with its SIL OFL 1.1 copyright/license retained. Japanese uses system fallback. Source Code Pro remains under Adobe's OFL. Optimistic reference fonts are moved to ignored artifacts/public-font-release/optimistic-originals, outside website/public and the generated website. A build guard compares the complete public font directory and SHA256 against the reviewed manifest and checks retained OFL notices. This deliberately changes typography; it does not claim pixel parity with react.dev.

## Review order and ownership

Use artifacts/public-font-release/review-inventory.json, not a blanket git add. It records every tracked deletion/modification and individual untracked file, grouped into SDK, examples, documentation, tooling and root metadata. Each entry identifies whether its status already existed before this task. Exact-content destinations identify possible unchanged moves; an unmatched deletion is not proof that no rewritten replacement exists. These are review groups, not staged commits.

1. SDK: packages/koyuki/src and tests versus removed src paths. Check exports, declarations and execution contracts.
2. Examples: standalone React business apps and their package consumers versus old samples.
3. Documentation: website, Learn/Reference/examples, browser regressions, licenses and developer docs. Historical evidence remains in ignored artifacts.
4. Tooling/configuration: scripts, CI, build configuration and root package metadata. Review this after the three functional groups.

The large inherited migration is not attributed to this font task. No inherited deletion has been restored or repeated. Current task changes are the font assets/manifests/notices, CSS, build guard, its regression tests and fixture import, font-sensitive browser expectations, and this release record.

## Candidate evidence

Validation logs, original failed attempts, screenshots, installed consumers, review inventory and candidate SHA256 manifest are retained in artifacts/public-font-release/. The candidate manifest fixes file content without creating a Git commit. A changed file invalidates that identity and requires a new candidate.

Local CI-equivalent commands: check, test, check:package, test:react:server, test:react:bookings, test:workers, docs:check, test:docs:examples, test:react:quick-start, test:docs:browser. Installed consumers test TS6/TS7, generated declarations, development/production execution; Workers uses local workerd/D1 and Workers-only types. Browser checks distinguish the existing Chromium suite from Ego desktop/mobile visual inspection.

Publication decision remains separate: after all local checks pass, review the grouped diff and run remote CI on the exact committed candidate before publishing alpha.10. Do not infer remote CI success from local logs.
