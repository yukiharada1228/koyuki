import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playwrightPage } from './playwright-adapter.mjs';

test('shared scenario focus, native keyboard and wait arguments reach Playwright', async () => {
  const calls = [];
  const tab = {
    keyboard: { async insertText(value) { calls.push(['text', this === tab.keyboard, value]); } },
    locator(selector) { return { async focus() { calls.push(['focus', selector]); } }; },
    async waitForFunction(...args) { calls.push(['wait', ...args]); return 'ready'; },
  };
  const page = playwrightPage(tab, {});
  const predicate = value => value.ready;
  const argument = { ready: true }, options = { timeout: 1000 };
  await page.focus('.cm-content');
  await page.keyboard.insertText('// current edit');
  assert.equal(await page.waitForFunction(predicate, argument, options), 'ready');
  assert.deepEqual(calls, [
    ['focus', '.cm-content'], ['text', true, '// current edit'], ['wait', predicate, argument, options],
  ]);
});

test('scenario HTTP status comes from the request context without creating a browser', async () => {
  const calls = [];
  const request = { async get(url) { assert.equal(this, request); calls.push(url); return { status: () => 404 }; } };
  assert.deepEqual(await playwrightPage({}, request).fetch('https://example.invalid/missing'), { status: 404 });
  assert.deepEqual(calls, ['https://example.invalid/missing']);
});
