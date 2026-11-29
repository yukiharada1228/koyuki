import { expandExamples } from "./content-source.mjs";
import { readFileSync, mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { marked, Marked } from "marked";
import { build } from "esbuild";
const root = resolve(import.meta.dirname, "..");
const output = join(root, ".build/website");
mkdirSync(output, { recursive: true });
const pages = JSON.parse(
  readFileSync(join(root, "website/pages.json"), "utf8"),
);
const escape = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
for (const page of pages) {
  let markdown = readFileSync(join(root, "website/content", page.file), "utf8");
  markdown = expandExamples(markdown, root);
  const inventory = JSON.parse(readFileSync(join(root, "website/api-inventory.json"), "utf8"));
  markdown = markdown.replace("<!-- api:signatures -->", inventory.filter(x => x.route === page.path).map(x => "### " + x.subpath + ": " + x.name + "\n\n生成宣言の抜粋（参照用）。\n\n```ts\n" + x.declarations.join("\n") + "\n```").join("\n\n"));
  markdown = markdown.replace("<!-- api:catalog -->", "| 入口 | export | 説明先 |\n| --- | --- | --- |\n" + inventory.map(x => `| ${x.subpath} | ${x.name} | [${x.route}](${x.route}) |`).join("\n"));
  const versionDiff = JSON.parse(readFileSync(join(root, "website/alpha8-api-diff.json"), "utf8"));
  markdown = markdown.replace("<!-- api:versions -->", "| 入口 | export | 公開alpha.8との宣言差 |\n| --- | --- | --- |\n" + versionDiff.map(x => `| ${x.subpath} | ${x.name} | ${x.kind} |`).join("\n"));
  const toc = [];
  let codeId = 0;
  const ids = new Map();
  page.html = new Marked({
    renderer: {
      heading({ text, depth }) {
        const base = slug(text),
          count = ids.get(base) || 0;
        ids.set(base, count + 1);
        const id = count ? `${base}-${count}` : base;
        if (depth === 2) toc.push({ id, text });
        return `<h${depth} id="${escape(id)}" tabindex="-1">${marked.parseInline(text)}</h${depth}>`;
      },
      code({ text, lang }) {
        const id = `code-${codeId++}`;
        return `<div class="code"><div class="code-toolbar"><span>${escape(lang || "code")}</span><button type="button" data-copy="${id}" aria-label="コードをコピー">コピー</button></div><pre><code id="${id}">${escape(text)}</code></pre></div>`;
      },
    },
  }).parse(markdown);
  page.toc = toc;
  page.text = markdown.replace(/[`#*]/g, "");
}
mkdirSync(join(output, "records"), { recursive: true });
copyFileSync(
  join(root, "docs/expense-withdrawal-study.md"),
  join(output, "records/expense-withdrawal-study.md"),
);
mkdirSync(join(output, "sources"), { recursive: true });
const sourceAssets = {
  "/sources/expense-lesson.tsx": "website/examples/expense-lesson.tsx",
  "/sources/0001_expenses.sql": "examples/expenses-workers/migrations/0001_expenses.sql",
  "/sources/withdrawal.patch": "scripts/fixtures/expense-withdrawal/change.patch",
};
for (const [url, source] of Object.entries(sourceAssets)) copyFileSync(join(root, source), join(output, url));
const urls = new Set(pages.map((p) => p.path));
for (const page of pages)
  for (const match of page.html.matchAll(/href="(\/[^"]*)"/g))
    if (
      !urls.has(match[1].split("#")[0]) &&
      match[1] !== "/records/expense-withdrawal-study.md" && !Object.hasOwn(sourceAssets, match[1])
    )
      throw Error(`Broken site link ${page.path}: ${match[1]}`);
for (const page of pages) {
  for (const match of page.html.matchAll(/href="((?:\/|#)[^"]*)"/g)) {
    const [path, hash] = match[1].split("#");
    if (!hash) continue;
    const target = path ? pages.find(p => p.path === path) : page;
    if (!target || !target.html.includes('id="' + decodeURIComponent(hash) + '"')) throw Error(`Broken heading link ${page.path}: ${match[1]}`);
  }
}
writeFileSync(join(root, "website/.pages.json"), JSON.stringify(pages));
await build({
  entryPoints: [join(root, "website/src/index.tsx")],
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  outdir: output,
  entryNames: "app",
  jsx: "automatic",
  jsxImportSource: "react",
  minify: true,
});
const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="JSX・Context・Hooksで業務を組み立てるTypeScriptフレームワーク"><title>Koyuki — Business logic, composed</title><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><noscript>JavaScriptを有効にしてください。Markdown版はリポジトリのwebsite/contentにあります。</noscript><script type="module" src="/app.js"></script></body></html>`;
for (const page of pages) {
  const dir = join(output, page.path);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), html);
}
writeFileSync(join(output, "404.html"), html);
console.log(
  `Built ${pages.length} pages with local search, code and link validation at ${output}`,
);
