import {checkPublicFonts} from './check-public-fonts.mjs';
import {createHeadingIds} from './heading-ids.mjs';
import { checkDocumentLinks } from './check-document-links.mjs';
import { expandExamples } from "./content-source.mjs";
import { createChallenges } from "./challenge-source.mjs";
import {
  readFileSync,
  mkdirSync,
  writeFileSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdtempSync,
  renameSync,
  readdirSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from 'node:url';
import Prism from "prismjs";
import { javascript } from "@codemirror/lang-javascript";
import { highlightCode } from "@lezer/highlight";
import { codeHighlight } from "./src/code-highlighting.ts";
import "prismjs/components/prism-bash.js";
import "prismjs/components/prism-sql.js";
import "prismjs/components/prism-json.js";
import { marked, Marked, Renderer } from "marked";
import { build } from "esbuild";
const root = resolve(import.meta.dirname, "..");
const challenges = createChallenges(readFileSync(join(root, 'website/examples/playground-domain.ts'), 'utf8'));
const pages = JSON.parse(
  readFileSync(join(root, "website/pages.json"), "utf8"),
);
const navigation = JSON.parse(readFileSync(join(root, 'website/navigation.json'), 'utf8'));
const groupKeys = navigation.map(group => group.section + ':' + group.id);
if (new Set(groupKeys).size !== groupKeys.length) throw Error('Duplicate navigation group');
for (const page of pages) {
  if (page.navigationGroup && !groupKeys.includes(page.section + ':' + page.navigationGroup))
    throw Error('Unknown navigation group: ' + page.path);
  if (page.section === 'Reference' && page.path !== '/reference' && !page.navigationGroup)
    throw Error('Reference page needs a navigation group: ' + page.path);
}
for (const group of navigation) {
  if (!pages.some(page => page.section === group.section && page.navigationGroup === group.id))
    throw Error('Empty navigation group: ' + group.id);
}
const pageByPath = new Map(pages.map(page => [page.path, page]));
if (pageByPath.size !== pages.length) throw Error('Duplicate page path');
for (const page of pages) {
  const visited = new Set([page.path]);
  page.ancestorPaths = [];
  let child = page;
  while (child.parentPath !== undefined) {
    const parent = pageByPath.get(child.parentPath);
    if (!parent) throw Error('Unknown navigation parent: ' + child.path);
    if (parent.section !== child.section || parent.navigationGroup !== child.navigationGroup)
      throw Error('Navigation parent must share section and group: ' + child.path);
    if (visited.has(parent.path)) throw Error('Cyclic navigation parent: ' + page.path);
    visited.add(parent.path);
    page.ancestorPaths.unshift(parent.path);
    child = parent;
  }
}
const output = join(root, ".build/website");
const escape = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
// Share CodeMirror's token roles with the editor; retain the existing other-language grammars.
function highlight(text, language) {
  if (!['js', 'javascript', 'jsx', 'ts', 'typescript', 'tsx'].includes(language))
    return Prism.languages[language] ? Prism.highlight(text, Prism.languages[language], language) : escape(text);
  const grammar = javascript({ typescript: ['ts', 'typescript', 'tsx'].includes(language), jsx: ['jsx', 'tsx'].includes(language) });
  let html = '';
  highlightCode(text, grammar.language.parser.parse(text), codeHighlight,
    (part, classes) => { html += classes ? `<span class="${classes}">${escape(part)}</span>` : escape(part); },
    () => { html += '\n'; });
  return html;
}
const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
const inventory = JSON.parse(
  readFileSync(join(root, "website/api-inventory.json"), "utf8"),
);
// Public names are case-sensitive: Workflow and workflow need distinct anchors.
const apiHeading = entry => entry.subpath + ': ' + entry.name;
const apiAnchors = new Map(inventory.map(entry => [apiHeading(entry), entry.subpath.replaceAll('/', '-') + '-' + entry.name]));
if (apiAnchors.size !== inventory.length || new Set(apiAnchors.values()).size !== inventory.length)
  throw Error('Public declaration anchors must be unique');
for (const page of pages) {
  let markdown = readFileSync(join(root, "website/content", page.file), "utf8");
  markdown = expandExamples(markdown, root, {showFilenames: page.path === '/'});
  markdown = markdown.replace('<!-- challenges -->', `<div data-challenge-navigation></div>\n\n` + challenges.map((challenge, index) =>
    `<section data-challenge-id="${escape(challenge.id)}">\n<h4 id="${escape(challenge.id)}" tabindex="-1"><span class="challenge-number">Challenge ${index + 1} of ${challenges.length}: </span>${escape(challenge.title)}</h4>\n<p>${escape(challenge.description)}</p>\n<div data-challenge-editor></div>\n</section>`).join('\n\n'));
  const declarations = new Map();
  markdown = markdown.replace(
    "<!-- api:signatures -->",
    inventory.filter(entry => entry.route === page.path).map(entry => {
      const key = JSON.stringify([entry.name, entry.module, entry.declarations]);
      const previous = declarations.get(key);
      const heading = "### " + apiHeading(entry) + "\n\n";
      if (previous) return heading + `[${apiHeading(previous)}と同じ宣言](#${apiAnchors.get(apiHeading(previous))})。この公開import先でも同じ型を利用できます。`;
      declarations.set(key, entry);
      return heading + "生成宣言の抜粋（参照用）。\n\n```ts\n" + entry.declarations.join("\n") + "\n```";
    }).join("\n\n"),
  );
  markdown = markdown.replace(
    "<!-- api:catalog -->",
    "| 入口 | export | 説明先 |\n| --- | --- | --- |\n" +
      inventory
        .map((x) => `| ${x.subpath} | [${x.name}](${x.route}#${apiAnchors.get(apiHeading(x))}) | [${x.route}](${x.route}) |`)
        .join("\n"),
  );
  const toc = [];
  let codeId = 0;
  const nextHeadingId = createHeadingIds();
  page.html = new Marked({
    renderer: {
      link(token) {
        if (!token.href.startsWith("https://")) return false;
        return Renderer.prototype.link.call(this, token).replace('<a ', '<a target="_blank" rel="noopener" ');
      },
      paragraph(token) {
        const html = Renderer.prototype.paragraph.call(this, token);
        return page.path === '/' && token.tokens?.length === 1 && token.tokens[0].type === 'link'
          ? html.replace('<p>', '<p class="home-section-action">').replace('</a>', '<svg width="24" height="24" aria-hidden="true"><use href="/icons/utility.svg#home-cta-arrow"/></svg></a>') : html;
      },
      heading({ text, depth }) {
        const id = nextHeadingId(apiAnchors.get(text) ?? slug(text));
        if (depth === 2 || depth === 3) toc.push({ id, text, depth });
        return `<h${depth}${page.path === "/" ? "" : ' class="doc-heading"'} id="${escape(id)}" tabindex="-1">${marked.parseInline(text)}${depth > 1 && page.path !== "/" ? `<a class="heading-anchor" href="#${escape(id)}" aria-label="${escape(text)}へのリンク"><svg width="20" height="20" viewBox="0 0 13 13" aria-hidden="true"><use href="/icons/utility.svg#heading-link"/></svg></a>` : ""}</h${depth}>`;
      },
      code({ text, lang }) {
        const id = `code-${codeId++}`;
        const [language, ...metadata] = (lang || '').split(/\s+/);
        const filename = metadata.find(part => part.startsWith('filename='))?.slice('filename='.length);
        const title = filename ? `<h3 class="code-title" title="${escape(filename)}">${escape(filename)}</h3>` : '';
        return `<div class="code">${title}<div class="code-toolbar"><span data-copy-host="${id}"></span></div><pre><code id="${id}">${highlight(text, language === "sh" ? "bash" : language)}</code></pre></div>`;
      },
    },
  }).parse(markdown);
  page.markdown = markdown;
  page.toc = toc;
  const plain = html => html
    .replace(/<[^>]*>/g, " ")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim();
  if (/<\/?(?:unknown|never|string|number|Result|Promise)>/.test(page.html))
    throw Error(`Wrap generic type notation in backticks instead of HTML tags: ${page.path}`);
  const headings = [...page.html.matchAll(/<h[234]\b[^>]*\sid="([^"]+)"[^>]*>([\s\S]*?)<\/h[234]>/g)];
  page.search = [{ path: page.path, title: page.title, section: page.section, category: page.section,
    text: plain(page.html.slice(0, headings[0]?.index ?? page.html.length)) },
    ...headings.map((heading, index) => ({
      path: page.path + "#" + heading[1],
      title: plain(heading[2]),
      section: page.title,
      category: page.section,
      text: plain(page.html.slice(heading.index + heading[0].length, headings[index + 1]?.index ?? page.html.length)),
    }))];
}
for (const entry of inventory) {
  const heading = pages.find(page => page.path === entry.route)?.toc.find(item => item.id === apiAnchors.get(apiHeading(entry)));
  if (heading?.text !== apiHeading(entry)) throw Error('Missing or incorrect public declaration heading: ' + apiHeading(entry));
}
const sourceAssets = {
 '/sources/CONTRIBUTING.md': 'CONTRIBUTING.md',
 '/sources/dynamic-operation-reference-check.ts': 'website/examples/dynamic-operation-reference-check.ts',
 '/sources/bookings-app.tsx': 'examples/react-server-bookings/app.tsx',
 '/sources/bookings-model.ts': 'examples/react-server-bookings/model.ts',
 '/sources/bookings-repository.ts': 'examples/react-server-bookings/repository.ts',
 '/sources/expense-repository.ts': 'examples/react-server-expenses/repository.ts',
 '/sources/expense-lesson.ts': 'examples/react-server-expenses/lesson.ts',
 '/sources/expense-verify.ts': 'examples/react-server-expenses/verify.ts',
 '/sources/expense-inspection-example.ts': 'examples/react-server-expenses/inspection-example.ts',
 '/sources/expense-verify-inspection.ts': 'examples/react-server-expenses/verify-inspection.ts',
 '/sources/expense-verify-composition.tsx': 'examples/react-server-expenses/verify-composition.tsx',
 '/sources/expense-ports.ts': 'examples/react-server-expenses/ports.ts',
 '/sources/expense-d1-repository.ts': 'examples/react-server-expenses/d1/repository.ts',
 '/sources/expense-d1-schema.sql': 'examples/react-server-expenses/d1/schema.sql',
};
const svgAssets = Object.fromEntries(readdirSync(join(root, 'website/public/icons'))
  .filter(name => name.endsWith('.svg'))
  .map(name => ['/icons/' + name, readFileSync(join(root, 'website/public/icons', name), 'utf8')]));
checkDocumentLinks(pages, sourceAssets, svgAssets);
checkPublicFonts(root);
if (existsSync(output)) {
  const history = join(root, "artifacts/website-builds");
  mkdirSync(history, { recursive: true });
  const previous = mkdtempSync(join(history, "previous-"));
  renameSync(output, join(previous, "website"));
  console.log(`Preserved previous generated website at ${previous}`);
}
mkdirSync(output, { recursive: true });
cpSync(join(root, "website/public"), output, { recursive: true });
cpSync(join(root, "website/licenses"), join(output, "licenses"), {
  recursive: true,
});
mkdirSync(join(output, "sources"), { recursive: true });
for(const [url, source] of Object.entries(sourceAssets)) copyFileSync(join(root, source), join(output, url));
writeFileSync(
  join(root, "website/.pages.json"),
  JSON.stringify(pages.map(({ markdown, ...page }) => page)),
);
// Preview the same current public package that the documentation teaches.
const playgroundSdk = await build({
  stdin: {
    contents: 'export {workflow,ok,err} from "koyuki";',
    resolveDir: root,
    sourcefile: "current-playground-sdk.js",
  },
  bundle: true,
  platform: "browser",
  format: "cjs",
  target: "es2017",
  define: { "process.env.NODE_ENV": '"production"' },
  write: false,
  minify: true,
  metafile: true,
});
writeFileSync(
  join(root, "website/.playground.json"),
  JSON.stringify({
    "/node_modules/koyuki/package.json": {
      code: JSON.stringify({
        name: "koyuki",
        version: JSON.parse(readFileSync(join(root, "package.json"))).version,
        main: "index.js",
        types: "index.d.ts",
      }),
      hidden: true,
    },
    "/node_modules/koyuki/index.js": {
      code: playgroundSdk.outputFiles[0].text,
      hidden: true,
    },
    // Keep the exported playground typed with the current SDK declarations.
    // Only the three implemented preview exports are exposed by this small package.
    "/node_modules/koyuki/index.d.ts": {
      code: "export { workflow } from './workflow.js';\nexport { ok, err } from './result.js';\n",
      hidden: true,
    },
    "/node_modules/koyuki/workflow.d.ts": {
      code: readFileSync(join(root, "dist/workflow.d.ts"), "utf8"),
      hidden: true,
    },
    "/node_modules/koyuki/result.d.ts": {
      code: readFileSync(join(root, "dist/result.d.ts"), "utf8"),
      hidden: true,
    },
    "/playground-domain.ts": readFileSync(
      join(root, "website/examples/playground-domain.ts"),
      "utf8",
    ),
    "/index.ts": readFileSync(
      join(root, "website/examples/playground-host.ts"),
      "utf8",
    ).replace("./playground-domain.js", "./playground-domain"),
    "/index.html": {
      code: '<!doctype html><html lang="ja"><head><meta charset="utf-8"></head><body><div id="app"></div><script src="index.ts"></script></body></html>',
      hidden: true,
    },
  }),
);
writeFileSync(join(root, 'website/.challenge.json'), JSON.stringify(challenges));
const client = await build({
  absWorkingDir: root,
  entryPoints: [join(root, "website/src/index.tsx")],
  bundle: true,
  splitting: true,
  chunkNames: "chunks/[name]-[hash]",
  format: "esm",
  platform: "browser",
  external: ["/fonts/*", "/icons/*", "/images/*"],
  target: "es2022",
  outdir: output,
  entryNames: "app",
  jsx: "automatic",
  jsxImportSource: "react",
  minify: true,
  metafile: true,
});
// Catch abandoned client modules in the build that actually resolves the site.
// This measures module reachability, not whether every export/expression is used.
const clientSources = readdirSync(join(root, 'website/src'), { recursive: true })
  .filter(name => /\.tsx?$/.test(name) && !name.endsWith('.d.ts'));
const bundledInputs = new Set(Object.keys(client.metafile.inputs).map(file => resolve(root, file)));
if (bundledInputs.has(join(root, 'website/pages.json'))) throw Error('Share the generated page index instead of bundling the route manifest twice');
if (bundledInputs.has(join(root, 'website/render.tsx'))) throw Error('Build-only renderer entered the browser bundle');
const unreferenced = clientSources.filter(name => !bundledInputs.has(join(root, 'website/src', name)));
if (unreferenced.length) throw Error('Unreferenced documentation client modules: ' + unreferenced.join(', '));
console.log(`Documentation client reachability: ${clientSources.length} runtime sources in the resolved bundle graph.`);
// Reuse the page components for build-time HTML; this entry is never shipped.
const serverHistory = join(root, 'artifacts/website-server-builds');
mkdirSync(serverHistory, { recursive: true });
const serverDirectory = mkdtempSync(join(serverHistory, 'render-'));
const serverEntry = join(serverDirectory, 'render.mjs');
await build({ entryPoints: [join(root, 'website/render.tsx')], outfile: serverEntry,
  bundle: true, platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic' });
const { renderPage, renderFavicon } = await import(pathToFileURL(serverEntry).href);
writeFileSync(join(output, "favicon.svg"), renderFavicon());
const html = (path, title) => `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" type="image/svg+xml" href="/favicon.svg"><meta name="description" content="JSX・Context・Hooksで業務を組み立てるTypeScriptフレームワーク"><title>${escape(title)} – Koyuki</title><script>try{document.documentElement.dataset.theme=localStorage.getItem("koyuki-theme")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")}catch{}</script><link rel="stylesheet" href="/app.css"></head><body><div id="root">${renderPage(path)}</div><noscript>検索・テーマ切替・実行プレビューにはJavaScriptが必要です。本文とリンクはそのまま読めます。</noscript><script type="module" src="/app.js"></script></body></html>`;
for (const page of pages) {
  const dir = join(output, page.path);
  mkdirSync(dir, { recursive: true });
  const document = html(page.path, page.title);
  if (!document.includes('<h1') || !document.includes('<article')) throw Error('Missing static page content: ' + page.path);
  writeFileSync(join(dir, "index.html"), document);
  writeFileSync(
    join(output, page.path === "/" ? "index.md" : page.path + ".md"),
    page.markdown,
  );
}
writeFileSync(join(output, "404.html"), html('/__not-found__', 'ページが見つかりません'));
console.log(
  `Built ${pages.length} pages with local search, code and link validation at ${output}`,
);
