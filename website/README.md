# Koyuki documentation

Run `npm ci`, then `npm run docs:dev`; open http://127.0.0.1:4173. This site describes the unpublished React-based development package. Published alpha.9 used a different authoring API; it is not the package described by the current Reference.

## Edit the site

| Change | Source |
| --- | --- |
| Lessons and API prose | `content/` |
| Routes and Reference groups | `pages.json`, `navigation.json` |
| Shared static and hydrated page tree | `src/App.tsx`, `src/components/` |
| Executable teaching code | `examples/`, `../examples/react-server-expenses/` |
| Build and local server | `build.mjs`, `render.tsx`, `serve.mjs` |
| Browser and build regressions | `tests/` |

Keep pure business rules separate from React composition and acceptance assertions. Link source panels to the normal example rather than its verifier. The client belongs to this documentation site, not the Koyuki package.

The [architecture guide](architecture.md) explains rendering, teaching examples, navigation, search and reference contracts. [Contributing](../CONTRIBUTING.md) covers repository-wide ownership and checks.

## Checks

- `npm run docs:check`: current public API coverage, links, build, client/build-entry type checking and static-document/API/ancestry/declaration/code-preservation/traversal tests, isolated invalid-navigation fixtures and server rebuild recovery. All direct `tests/*.test.mjs` files run here, including the shared browser-scenario bridge’s focus, native keyboard, wait arguments and HTTP status checks; these unit checks do not launch a browser. The build also checks that every runtime module under `website/src` is reached by the resolved esbuild module graph, including lazy imports. Ambient declarations are excluded; this is not an unused-export or expression analysis.
- `npm run test:docs:examples`: install a tarball into a separate project, type-check the public imports and examples (including the exact TSX fences in the root README), emit declarations, consume those declarations, and execute the examples with TypeScript 6/7.

- `npm run test:react:server`: real React lifecycle/dispatch contracts and development/production package consumers.
- `npm run test:react:bookings`: standalone React/SQLite/HTTP application contracts.
- `npm run test:react:quick-start`: the exact Learn sources in a standalone package, TypeScript 6/7, emitted declarations and development/production execution. `prepare:react:quick-start -- /unused/path` prepares that small project without SQLite.
- `npm run test:workers`: installed-package TS6/7 and generated declarations with Workers-only types, then overlapping HTTP requests and the expense lesson in local workerd/D1, including restart recovery. Both Node compatibility features are explicitly disabled. The fixture is not a production deployment test.
- `npm run test:docs:browser`: CI Chromium adapter. Build/serve the site first and install Chromium with `npx playwright install chromium`. Local browser work uses ego-browser. Both adapters call `tests/scenarios.mjs`; the current API checks and the reusable UI checks in `tests/parity-scenarios.mjs` are both required. `tests/layout-scenario.mjs` additionally checks all pages at 390/1023/1024/1535/1536/1920px in both themes and preserves mobile/wide screenshots and measured rectangles.

## Local Ego Lite

Read the installed ego-browser skill and run `ego-browser skill`. Select a TaskSpace according to its guide, import `runEgo` from the absolute file URL of `website/tests/ego-adapter.mjs`, and call it with a new absolute evidence output path. It reuses p1. Inspect the returned outcome, then finish the space in a separate last browser script.

## Evidence and attribution

Use the [completion audit](../docs/completion-audit.md) for current results and remaining work, and the [browser guide](../docs/docs-browser-regression.md) for environment and evidence limits. Do not add rolling test counts to this README. The [reference review](../docs/react-dev-fidelity.md) records pinned React/react.dev revisions, REA scope and visual comparisons.

[Licenses and provenance](licenses/README.md) cover copied artwork, code, content and fonts. Optimistic font redistribution permission remains unconfirmed; local display does not establish permission to redistribute it. No React affiliation is claimed.
