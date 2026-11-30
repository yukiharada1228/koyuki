import {marked} from 'marked';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const pages = JSON.parse(readFileSync(join(root, 'website/.pages.json'), 'utf8'));
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
for (const page of pages) test('static content and title: ' + page.path, () => {
  const html = readFileSync(join(root, '.build/website', page.path, 'index.html'), 'utf8');
  assert.ok(html.includes(page.html), 'the complete indexed lesson is in the HTTP document');
  assert.ok(html.includes('<title>' + escape(page.title) + ' – Koyuki</title>'));
  assert.ok(!html.includes('<div id="root"></div>'));
  assert.ok(!html.includes('<iframe'), 'business previews are not started by static rendering');
  assert.ok(!html.includes('artifacts/website-server-builds'), 'build-only renderer is not exposed');
});
test('static 404 includes its heading and return link', () => {
  const html = readFileSync(join(root, '.build/website/404.html'), 'utf8');
  assert.ok(html.includes('ページが見つかりません'));
  assert.ok(html.includes('Quick Startへ戻る'));
  assert.ok(html.includes('LEARN KOYUKI'));
  assert.ok(!html.includes('class="toc"'), 'a missing page has no empty contents navigation');
});

test('React API exports lead to their own reference and generated declarations', () => {
  const inventory = JSON.parse(readFileSync(join(root, 'website/api-inventory.json'), 'utf8'));
  const expected = {
    createServerRoot: 'createServerRoot', ServerRootOptions: 'createServerRoot',
    defineServerOperation: 'defineServerOperation', ServerOperationDefinition: 'defineServerOperation',
    ServerOperation: 'ServerOperation', ServerOperationProps: 'ServerOperation',
  };
  const records = inventory.filter(item => item.subpath === 'koyuki/react-server');
  assert.equal(records.length, Object.keys(expected).length);
  for (const record of records) {
    const route = '/reference/react-server/' + expected[record.name];
    assert.equal(record.route, route);
    const page = pages.find(item => item.path === route);
    assert.ok(page, 'the API destination exists');
    assert.ok(page.html.includes('koyuki-react-server-' + record.name), 'exact declaration has a heading');
  }
  const overview = pages.find(item => item.path === '/reference/react-server');
  for (const route of new Set(records.map(item => item.route))) assert.ok(overview.html.includes('href="' + route + '"'));
});

test('generated ancestry is shared by static breadcrumbs and the selected sidebar', () => {
  const parents = {
    '/reference/react-server/createServerRoot': '/reference/react-server',
    '/reference/react-server/defineServerOperation': '/reference/react-server',
    '/reference/react-server/ServerOperation': '/reference/react-server',
    '/reference/result/fromThrowable': '/reference/result',
    '/reference/result/fromPromise': '/reference/result',
    '/reference/pipelines/bindMutation': '/reference/pipelines',
    '/reference/pipelines/defineAction': '/reference/pipelines',
    '/reference/pipelines/process': '/reference/pipelines',
    '/reference/pipelines/declarations': '/reference/pipelines',
    '/reference/pipelines/collectEffects': '/reference/pipelines',
    '/reference/contracts/withReplay': '/reference/contracts',
    '/reference/contracts/transactions': '/reference/contracts',
    '/reference/contracts/auditRecord': '/reference/contracts',
    '/reference/contracts/retryEffect': '/reference/contracts',
    '/reference/contracts/observation': '/reference/contracts',
    '/reference/tooling/schemaParser': '/reference/tooling',
    '/reference/tooling/describeFlow': '/reference/tooling',
    '/reference/tooling/model-testing': '/reference/tooling',


  };
  for (const page of pages.filter(page => page.parentPath)) {
    assert.ok(Object.hasOwn(parents, page.path));
    assert.deepEqual(page.ancestorPaths, [parents[page.path]]);
    const html = readFileSync(join(root, '.build/website', page.path, 'index.html'), 'utf8');
    assert.match(html, /<nav class="breadcrumb" aria-label="パンくず">/);
    assert.ok(html.includes('class="navigation-parent" data-expanded="true"'));
    const breadcrumb = html.match(/<nav class="breadcrumb"[^>]*>(.*?)<\/nav>/s)?.[1];
    assert.ok(breadcrumb.includes('href="/reference"'));
    assert.ok(breadcrumb.includes('href="' + page.parentPath + '"'));
  }
});

test('identical declarations share one code listing while every public entry keeps its heading', () => {
  const inventory = JSON.parse(readFileSync(join(root, 'website/api-inventory.json'), 'utf8'));
  let duplicates = 0;
  for (const page of pages) {
    const records = inventory.filter(record => record.route === page.path);
    const unique = new Map();
    for (const record of records) {
      const key = JSON.stringify([record.name, record.module, record.declarations]);
      const previous = unique.get(key);
      if (previous) {
        const anchor = previous.subpath.replaceAll('/', '-') + '-' + previous.name;
        assert.ok(page.html.includes('href="#' + anchor + '"'), 'the alternate entry points to the exact declaration');
        duplicates++;
      } else unique.set(key, record);
      assert.ok(page.html.includes('id="' + record.subpath.replaceAll('/', '-') + '-' + record.name + '"'));
    }
    assert.equal((page.html.match(/生成宣言の抜粋/g) ?? []).length, unique.size);
  }
  assert.ok(duplicates > 0, 'the current package has shared core/root exports');
});


test('static contents navigation exposes a list before hydration', () => {
  for (const page of pages.filter(page => page.path !== '/' && page.toc.length)) {
    const html = readFileSync(join(root, '.build/website', page.path, 'index.html'), 'utf8');
    const list = html.match(/<ul class="toc-links" role="list">([\s\S]*?)<\/ul>/);
    assert.ok(list, page.path + ': semantic contents list is in the HTTP document');
    assert.equal((list[1].match(/<li>/g) || []).length, page.toc.length + 1);
    assert.equal((list[1].match(/<a /g) || []).length, page.toc.length + 1);
  }
});


test('external documentation links preserve the document and internal links keep normal navigation', () => {
  let external = 0;
  for (const page of pages) {
    const html = readFileSync(join(root, '.build/website', page.path, 'index.html'), 'utf8');
    for (const [anchor] of html.matchAll(/<a\b[^>]*>/g)) {
      if (/href="https:\/\//.test(anchor)) {
        external++;
        assert.ok(anchor.includes('target="_blank"'), page.path + ': external link opens separately');
        assert.ok(/rel="[^"]*\bnoopener\b/.test(anchor), page.path + ': external link has no opener');
      } else if (/href="(?:\/|#)/.test(anchor)) assert.ok(!anchor.includes('target='), page.path + ': local link uses the same document');
    }
  }
  assert.ok(external > 0, 'the actual external documentation link was checked');
});


test('syntax highlighting preserves every displayed code sample and its copyable text', () => {
  const decode = html => html.replace(/<\/?span\b[^>]*>/g, '')
    .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'").replaceAll('&amp;', '&');
  const languages = new Set();
  let count = 0;
  for (const page of pages) {
    const file = page.path === '/' ? 'index.md' : page.path.slice(1) + '.md';
    const markdown = readFileSync(join(root, '.build/website', file), 'utf8');
    const expected = [];
    marked.walkTokens(marked.lexer(markdown), token => {
      if (token.type === 'code') { expected.push(token.text); languages.add(token.lang); }
    });
    const actual = [...page.html.matchAll(/<pre><code id="code-\d+">([\s\S]*?)<\/code><\/pre>/g)].map(match => decode(match[1]));
    assert.deepEqual(actual, expected, page.path + ': tokens must not change whitespace, Unicode, generics or escaped markup');
    count += actual.length;
  }
  assert.ok(count > 0);
  for (const language of ['ts', 'tsx', 'sql', 'json']) assert.ok(languages.has(language), 'exercised language: ' + language);
  assert.ok(languages.has('sh') || languages.has('bash'), 'shell examples remain covered');
});


test('document traversal exposes ordinary previous and next links before hydration', () => {
  for (const page of pages) {
    const html = readFileSync(join(root, '.build/website', page.path, 'index.html'), 'utf8');
    const siblings = pages.filter(candidate => candidate.section === page.section);
    const index = siblings.findIndex(candidate => candidate.path === page.path);
    const expected = [siblings[index - 1], siblings[index + 1]].filter(Boolean);
    const nav = html.match(/<nav class="page-navigation" aria-label="前後のページ">([\s\S]*?)<\/nav>/);
    if (!expected.length) { assert.ok(!nav, page.path + ': no empty traversal landmark'); continue; }
    assert.ok(nav, page.path + ': traversal landmark exists before JavaScript');
    assert.equal((nav[1].match(/<a /g) || []).length, expected.length);
    for (const destination of expected) {
      assert.ok(nav[1].includes('href="' + destination.path + '"'), destination.path);
      assert.ok(nav[1].includes(escape(destination.title)), destination.title);
    }
    assert.equal((nav[1].match(/#nav-arrow/g) || []).length, expected.length);
  }
});


test('home omits document-only controls while documentation and 404 retain their heading shell', () => {
  const home = readFileSync(join(root, '.build/website/index.html'), 'utf8');
  for (const marker of ['class="page-top"', 'class="breadcrumb"', 'data-copy-page', 'COMPOSE YOUR BUSINESS'])
    assert.ok(!home.includes(marker), 'home does not generate hidden document-only UI: ' + marker);
  assert.ok(readFileSync(join(root, '.build/website/index.md'), 'utf8').includes('Koyuki'), 'home Markdown remains available');
  for (const page of pages.filter(page => page.path !== '/')) {
    const html = readFileSync(join(root, '.build/website', page.path, 'index.html'), 'utf8');
    assert.ok(html.includes('class="page-top"'), page.path + ': document heading shell remains');
    assert.ok(html.includes('data-copy-page'), page.path + ': Markdown copy remains');
  }
  const missing = readFileSync(join(root, '.build/website/404.html'), 'utf8');
  assert.ok(missing.includes('class="page-top"'));
  assert.ok(!missing.includes('data-copy-page'), 'missing documents have no unavailable copy action');
});

test('search retains every indexed document heading when heading attributes change', () => {
  for (const page of pages) {
    const headings = [...page.html.matchAll(/<h[234]\b[^>]*\sid="([^"]+)"[^>]*>/g)];
    for (const heading of headings)
      assert.ok(page.search.some(hit => hit.path === page.path + '#' + heading[1]), page.path + '#' + heading[1]);
  }
  const reference = pages.find(page => page.path === '/reference/react-server/createServerRoot');
  assert.ok(reference.search.some(hit => hit.path.endsWith('#renderasync-children-とunmountasync')));
});

test('home code labels identify the actual executable source without entering copied code', () => {
  const home = pages.find(page => page.path === '/');
  const files = ['website/examples/react-server-domain.ts','website/examples/react-server.tsx','examples/react-server-expenses/policy.tsx','examples/react-server-expenses/lesson.ts','examples/react-server-expenses/inspect.ts'];
  const titles = [...home.html.matchAll(/<h3 class="code-title" title="([^"]+)">([^<]+)<\/h3>/g)];
  assert.deepEqual(titles.map(match => match[1]), files.map(file => file.split('/').at(-1)));
  for (const [index, file] of files.entries()) {
    assert.equal(titles[index][1], titles[index][2]);
    assert.ok(readFileSync(join(root,'.build/website/index.md'),'utf8').includes(readFileSync(join(root,file),'utf8')), 'the label uses the complete existing source');
  }
  assert.equal((home.html.match(/data-copy-host=/g) || []).length, files.length);
  for (const page of pages.filter(page => page.path !== '/')) assert.ok(!page.html.includes('class="code-title"'), 'ordinary documentation code layout is unchanged');
});

test('home learning actions preserve their original destinations and leave inline prose links alone', () => {
  const home = pages.find(page => page.path === '/');
  const actions = [...home.html.matchAll(/<p class="home-section-action"><a href="([^"]+)">([^<]+)<svg/g)];
  assert.deepEqual(actions.map(match => match[1]), ['/learn/domain','/learn/react','/learn/expense-workflow','/learn/persistence','/reference/contracts/observation']);
  assert.equal((home.html.match(/utility.svg#home-cta-arrow/g) || []).length, actions.length);
  assert.ok(home.html.includes('同じ提出済み経費を、上長と本人で試します。<a href="/sources/expense-inspection-example.ts"'));
  for (const page of pages.filter(page => page.path !== '/')) assert.ok(!page.html.includes('home-section-action'));
});
