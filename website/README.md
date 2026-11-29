# Koyuki documentation

Run `npm ci`, then `npm run docs:dev`. Open http://127.0.0.1:4173.
`npm run docs:check` builds all routes, checks internal links, and type-checks the documentation client. `npm run test:authoring:package` type-checks, emits declarations for, and executes the embedded Quick Start and composition fixture through installed public imports with TypeScript 6/7.

Content is in `content/`, navigation in `pages.json`, the executable Quick Start in `examples/quickstart.tsx`. The browser application in `src/` is an ordinary React documentation UI; it is not part of Koyuki's runtime or npm distribution. Output is `.build/website/`. The local server returns HTTP 404 for unknown routes.

The layout and progressive learning structure reference react.dev. Koyuki has its own identity, content and implementation. No React logo or React documentation prose is bundled. React and react.dev are MIT-licensed upstream projects; their source snapshots and original licenses remain under ignored `artifacts/react-reference/`. See `docs/react-experience-reorganization.md` for pinned revisions, evidence and limitations.

## Issue #9 follow-up checks

- `npm run docs:api:check`: checks every public export (values, types and JSX/testing subpaths) against `api-inventory.json` and its explanation route. `npm run docs:api:update` updates the inventory for deliberate reviewed API changes. `alpha8-api-baseline.json` is the fixed npm alpha.8 declaration snapshot; `alpha8-api-diff.json` records differences.
- `npm run test:docs:examples`: installs the development tarball in a separate project, verifies the embedded Quick Start and expense lesson with TS6/7, emitted declarations and negative types.
- `npm run test:expenses:withdrawal:package`: verifies the public alpha.8 lesson and the full persistent withdrawal consumer with Workers types and local workerd/D1.
- `npm run test:docs:browser`: real Chromium contract for CI; build and serve the site first, then install Chromium with `npx playwright install chromium`. Local interactive browser work follows ego-browser. Both adapters use `tests/scenarios.mjs`. See `docs/docs-browser-regression.md` for baseline dimensions, screenshots, differences and remaining limitations.
- Study materials are prepared with `node scripts/prepare-authoring-study.mjs`; they contain expanded source excerpts rather than empty include directives.

The screenshot baselines are review evidence, not a claim of pixel equality with react.dev or across platforms. The documentation UI alone depends on React and Playwright is a dev-only browser test dependency; neither changes Koyuki runtime dependencies.

### Local Ego Lite adapter

Run `ego-browser skill` first. In `ego-browser nodejs`, select a TaskSpace following that guide, then import `runEgo` from the absolute file URL of `website/tests/ego-adapter.mjs` and call `await runEgo(task, {output: "/absolute/new/evidence/path"})`. It returns the space ID and check list. Review the returned outcome, then finish the TaskSpace in a separate last browser script as the guide requires. `runEgo` reuses p1 and never closes user tabs.
