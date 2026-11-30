import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

function fixture(context: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'koyuki-distribution-cleanup-'));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'scripts'));
  copyFileSync(new URL('../scripts/archive-stale-dist.mjs', import.meta.url), join(root, 'scripts/archive-stale-dist.mjs'));
  const run = () => {
    const result = spawnSync(process.execPath, ['scripts/archive-stale-dist.mjs'], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
  };
  return { root, run };
}

test('distribution cleanup preserves obsolete bytes outside the package and retains supported or unrelated files', context => {
  const { root, run } = fixture(context);
  run();
  assert(!existsSync(join(root, 'artifacts')));
  mkdirSync(join(root, 'dist/data.js'), { recursive: true });
  mkdirSync(join(root, 'packages/koyuki/src'), { recursive: true });
  writeFileSync(join(root, 'packages/koyuki/src/index.ts'), 'export {};');
  const supported = new Map([['index.js', 'export {};'], ['index.d.ts', 'export {};'], ['notes.txt', 'keep']]);
  for (const [name, bytes] of supported) writeFileSync(join(root, 'dist', name), bytes);
  const obsolete = new Map([['legacy.js', Buffer.from([0, 255, 10])], ['legacy.d.ts', Buffer.from('declare const previous: unique symbol;')]]);
  for (const [name, bytes] of obsolete) writeFileSync(join(root, 'dist', name), bytes);
  run();
  const history = join(root, 'artifacts/distribution-builds');
  const archives = readdirSync(history);
  assert.equal(archives.length, 1);
  for (const [name, bytes] of obsolete) {
    assert(!existsSync(join(root, 'dist', name)));
    assert.deepEqual(readFileSync(join(history, archives[0]!, name)), bytes);
  }
  for (const [name, bytes] of supported) assert.equal(readFileSync(join(root, 'dist', name), 'utf8'), bytes);
  assert(existsSync(join(root, 'dist/data.js')));
  run();
  assert.deepEqual(readdirSync(history), archives);
});

test('a later obsolete build cannot replace an earlier archived file with the same name', context => {
  const { root, run } = fixture(context);
  mkdirSync(join(root, 'dist'));
  writeFileSync(join(root, 'dist/legacy.js'), 'first');
  run();
  const history = join(root, 'artifacts/distribution-builds'), first = readdirSync(history)[0]!;
  writeFileSync(join(root, 'dist/legacy.js'), 'second');
  run();
  const archives = readdirSync(history), second = archives.find(name => name !== first);
  assert.equal(archives.length, 2);
  assert(second);
  assert.equal(readFileSync(join(history, first, 'legacy.js'), 'utf8'), 'first');
  assert.equal(readFileSync(join(history, second, 'legacy.js'), 'utf8'), 'second');
});
