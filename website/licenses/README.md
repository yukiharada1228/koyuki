# Documentation assets and fonts

Published typography uses Figtree (Copyright 2022 The Figtree Project Authors), under SIL Open Font License 1.1, retained in [figtree-OFL.txt](figtree-OFL.txt). The variable TTF is an unmodified copy from the pinned Google Fonts commit recorded with its SHA256 in font-sources.json. The OFL permits bundling and redistribution with its copyright and license retained; fonts are not relicensed under Koyuki MIT. Japanese glyphs use the visitor’s system fonts.

Source Code Pro retains Adobe’s SIL OFL 1.1 in [source-code-pro-OFL.txt](source-code-pro-OFL.txt).

Optimistic is not shipped. Its former local reference files and provenance are preserved outside the public source and build under artifacts/public-font-release/ and earlier fidelity records. No redistribution permission is claimed. The common layout and interactions follow react.dev; font and resulting line breaks intentionally differ.

react.dev repository content is attributed to Meta Platforms, Inc. and affiliates under CC-BY-4.0; its license is included here. See https://github.com/reactjs/react.dev and https://react.dev/. Layout and typography have been adapted to Koyuki. React's logo, product descriptions, and API content are not used as Koyuki branding.

The Note and Pitfall SVGs under `/icons/` come from `src/components/Icon/IconNote.tsx` and `IconPitfall.tsx` at react.dev commit `15653c0f9b95d6c4845e614e5bcc94c7ee2128f6`. Copyright Meta Platforms, Inc. and affiliates; MIT notice is retained in `react-MIT.txt` and each SVG. JSX attributes were converted to static SVG attributes; the shapes are unchanged. They are decorative masks for documentation callouts, not Koyuki branding.

Utility symbols in `/icons/utility.svg` retain the static artwork from react.dev commit `15653c0f9b95d6c4845e614e5bcc94c7ee2128f6`: IconSearch, IconHamburger, IconClose, IconCopy and TopNav's darkIcon/lightIcon/githubIcon. Copyright Meta Platforms, Inc. and affiliates; MIT notice is retained in the SVG and `react-MIT.txt`. JSX spellings were converted to SVG attributes and inherited SVG defaults reset at each symbol; Koyuki's snowflake and branding are not sourced from React. Extraction and source hashes are recorded under `artifacts/react-dev-fidelity/shared-style-audit/`.

Table layout and cell spacing follow `src/styles/index.css` at the same pinned react.dev commit. The rules are scoped to Koyuki documentation articles and retain the upstream MIT attribution in `react-MIT.txt`. The comparison records distinguish the fixed source from the live site.

Prose list rhythm, links and the Learn card are adapted from MDXComponents.tsx, Link.tsx and SimpleCallout.tsx at the pinned commit above. No React lesson text is copied; the code adaptations retain the MIT attribution in `react-MIT.txt`.

The shared CodeMirror token roles and code palette are adapted from CodeBlock/CodeBlock.tsx and styles/sandpack.css at the pinned commit. TypeScript type names additionally use the definition role. Existing Prism grammars remain for Bash, SQL and JSON. Copy controls are a Koyuki feature, positioned in ordinary block margins; their presence is not claimed as react.dev pixel parity.

Document traversal cards and the nav-arrow symbol are adapted from DocsFooter.tsx and IconNavArrow.tsx at the pinned react.dev commit above, under the retained MIT notice. Koyuki uses semantic nav/ordinary anchors and Japanese labels. Card minimum width is bounded by its grid cell to prevent overlap at narrow desktop widths; it is not claimed as pixel parity with the reference's fixed 320px minimum.

Home section gradients, borders, typography and responsive spacing follow Layout/HomeContent.js and tailwind.config.js at the same pinned commit, with the retained MIT notice. The Koyuki snowflake is centered without distortion in the reference's 10:9 logo slot; it does not use React's logo. Koyuki's business examples and section text remain distinct.

Search surfaces follow styles/algolia.css at the pinned react.dev commit. Static document, heading, history, favorite and return artwork in `/icons/search.svg` is from Algolia DocSearch 3.8.3 (MIT, copyright 2015-present Algolia, Inc.). The MIT notice is retained in `docsearch-MIT.txt`; path data was verified against the pinned npm package. The filled favorite is a presentation variant. No Algolia logo or powered-by claim is used: Koyuki searches its own local index and does not depend on DocSearch at runtime. Provenance is recorded under `artifacts/react-dev-fidelity/search-surface-comparison/`.

Breadcrumb artwork follows Breadcrumbs.tsx at the pinned react.dev commit. Its path is retained under the MIT attribution in react-MIT.txt; source hash and exact path are recorded in artifacts/react-dev-fidelity/breadcrumb-artwork/source.json. Sidebar chevrons are separate and unchanged.

Deep Dive book artwork is adapted without path changes from IconDeepDive.tsx at the pinned react.dev commit, under the retained MIT notice. `/icons/deep-dive.svg` is a decorative CSS mask; existing nav-arrow artwork supplies the disclosure direction.

Heading permalink artwork in `/icons/utility.svg#heading-link` preserves both paths from MDX/Heading.tsx at the pinned react.dev commit, under the retained MIT notice. Document heading spacing and zero-size anchor placement follow the corresponding index.css rules. Koyuki additionally outlines the visible SVG for keyboard focus.

The two unmodified preview gradient PNGs in `/images/` come from `public/images/meta-gradient.png` and `meta-gradient-dark.png` at react.dev commit `15653c0f9b95d6c4845e614e5bcc94c7ee2128f6`. Attribution: Meta Platforms, Inc. and affiliates; repository content is CC-BY-4.0, retained in `react-dev-CC-BY-4.0.txt`. Source URLs, hashes and dimensions are recorded in `home-preview-sources.json`. They are abstract backgrounds, not Koyuki branding; filenames were renamed, image bytes were not changed.
