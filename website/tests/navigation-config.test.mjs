import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = resolve(import.meta.dirname, '../..');
const pages = JSON.parse(readFileSync(join(root, 'website/pages.json'), 'utf8'));
const groups = JSON.parse(readFileSync(join(root, 'website/navigation.json'), 'utf8'));
const cases = [
  ['duplicate', pages, [...groups, groups[0]], 'Duplicate navigation group'],
  ['unknown', pages.map(page => page.path === '/reference/workflow' ? { ...page, navigationGroup: 'missing' } : page), groups, 'Unknown navigation group'],
  ['unassigned', pages.map(page => page.path === '/reference/workflow' ? { ...page, navigationGroup: undefined } : page), groups, 'Reference page needs a navigation group'],
  ['empty', pages, [...groups, { section: 'Reference', id: 'empty', title: 'Empty' }], 'Empty navigation group'],
  ['duplicate-path', [...pages, pages[0]], groups, 'Duplicate page path'],
  ['missing-parent', pages.map(page => page.path.endsWith('/createServerRoot') ? { ...page, parentPath: '/missing-parent' } : page), groups, 'Unknown navigation parent'],
  ['cross-group-parent', pages.map(page => page.path.endsWith('/createServerRoot') ? { ...page, parentPath: '/reference/workflow' } : page), groups, 'Navigation parent must share section and group'],
  ['self-parent', pages.map(page => page.path.endsWith('/createServerRoot') ? { ...page, parentPath: page.path } : page), groups, 'Cyclic navigation parent'],
  ['cyclic-parent', pages.map(page => page.path === '/reference/react-server' ? { ...page, parentPath: '/reference/react-server/createServerRoot' } : page), groups, 'Cyclic navigation parent'],
];
for (const [name, routes, navigation, expected] of cases) test('invalid navigation preserves generated output: ' + name, () => {
  mkdirSync(join(root, 'artifacts'), { recursive: true });
  const fixture = mkdtempSync(join(root, 'artifacts/navigation-config-'));
  mkdirSync(join(fixture, 'website/examples'), { recursive: true });
  mkdirSync(join(fixture, 'website/src'), { recursive: true });
  copyFileSync(join(root, 'website/src/code-highlighting.ts'), join(fixture, 'website/src/code-highlighting.ts'));
  mkdirSync(join(fixture, '.build/website'), { recursive: true });
  for (const file of ['build.mjs','challenge-source.mjs','content-source.mjs','check-document-links.mjs','heading-ids.mjs','check-public-fonts.mjs'])
    copyFileSync(join(root, 'website', file), join(fixture, 'website', file));
  copyFileSync(join(root, 'website/examples/playground-domain.ts'), join(fixture, 'website/examples/playground-domain.ts'));
  writeFileSync(join(fixture, 'website/pages.json'), JSON.stringify(routes));
  writeFileSync(join(fixture, 'website/navigation.json'), JSON.stringify(navigation));
  const sentinel = join(fixture, '.build/website/kept.html');
  writeFileSync(sentinel, '<p>Prior generated content</p>');
  const result = spawnSync(process.execPath, [join(fixture, 'website/build.mjs')], { encoding: 'utf8', timeout: 10000 });
  assert.notEqual(result.status, 0);
  assert.ok(result.stderr.includes(expected), result.stderr);
  assert.equal(readFileSync(sentinel, 'utf8'), '<p>Prior generated content</p>');
});
