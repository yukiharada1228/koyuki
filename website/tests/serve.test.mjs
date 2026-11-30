import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, renameSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

test('docs server survives a missing build and serves the next generation', async () => {
  const root = resolve(import.meta.dirname, '../..');
  const artifacts = join(root, 'artifacts/website-server-tests');
  mkdirSync(artifacts, { recursive: true });
  const fixture = mkdtempSync(join(artifacts, 'rebuild-'));
  mkdirSync(join(fixture, 'website'));
  copyFileSync(join(root, 'website/serve.mjs'), join(fixture, 'website/serve.mjs'));
  const reservation = createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));
  const child = spawn(process.execPath, [join(fixture, 'website/serve.mjs')], {
    env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let errors = '';
  child.stderr.on('data', chunk => { errors += chunk; });
  try {
    const [ready] = await once(child.stdout, 'data', { signal: AbortSignal.timeout(5000) });
    assert.match(String(ready), new RegExp('127.0.0.1:' + port));
    const request = path => fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(5000) });
    const missing = await request('/');
    assert.equal(missing.status, 503);
    assert.equal(missing.headers.get('retry-after'), '1');
    assert.match(await missing.text(), /being rebuilt/);
    const output = join(fixture, '.build/website');
    mkdirSync(output, { recursive: true });
    writeFileSync(join(output, 'index.html'), '<h1>First generation</h1>');
    writeFileSync(join(output, '404.html'), '<h1>Missing</h1>');
    mkdirSync(join(output, 'sources'));
    for (const extension of ['ts', 'tsx', 'sql']) {
      const source = extension === 'sql' ? 'SELECT 1;' : 'export const sample = "source";';
      writeFileSync(join(output, 'sources', 'example.' + extension), source);
      const response = await request('/sources/example.' + extension);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('content-type'), 'text/plain; charset=utf-8');
      assert.equal(await response.text(), source);
    }
    const image=join(root,'website/public/images/preview-gradient-light.png');
    copyFileSync(image,join(output,'preview.png'));
    const png=await request('/preview.png');
    assert.equal(png.headers.get('content-type'),'image/png');
    assert.deepEqual(Buffer.from(await png.arrayBuffer()),readFileSync(image));
    assert.match(await (await request('/')).text(), /First generation/);
    assert.equal((await request('/unknown')).status, 404);
    renameSync(output, join(fixture, '.build/previous'));
    assert.equal((await request('/unknown')).status, 503);
    mkdirSync(output);
    writeFileSync(join(output, 'index.html'), '<h1>Next generation</h1>');
    const next = await request('/');
    assert.equal(next.status, 200);
    assert.match(await next.text(), /Next generation/);
    assert.equal(child.exitCode, null);
    assert.equal(errors, '');
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, 'exit');
      child.kill();
      await stopped;
    }
  }
});
