import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement, Fragment } from 'react';
import { createServerRoot, defineServerOperation, ServerOperation, type ServerOperationDefinition } from '../packages/koyuki/src/react-server.js';

test('typed operation names reject blank or padded stable identities without normalization', () => {
  for (const name of ['', ' ', '\n', ' approve', 'approve ', '\texpense.approve.v1'])
    assert.throws(() => defineServerOperation<number, number>(name), /non-empty without surrounding whitespace/);
  for (const name of ['expense.approve.v1', '経費.承認.v1', 'approve expense'])
    assert.equal(defineServerOperation<number, number>(name).name, name);
});

test('component and host registration reject invalid names before business execution', async () => {
  let calls = 0;
  for (const name of ['', ' ', ' approve', 'approve ']) {
    for (const element of [
      createElement(ServerOperation, { name, onExecute: () => ++calls }),
      createElement('koyuki-operation', { name, onExecute: () => ++calls }),
    ]) {
      const root = createServerRoot({ onError: () => {} });
      try {
        await assert.rejects(root.renderAsync(element), /non-empty without surrounding whitespace/);
        await assert.rejects(root.executeByName(name, undefined), /Unknown operation/);
      } finally { await root.unmountAsync(); }
    }
  }
  assert.equal(calls, 0);
});

test('host updates validate the next name and handler before accepting new props', async () => {
  let calls = 0;
  for (const element of [
    createElement('koyuki-operation', { name: ' approve', onExecute: () => ++calls }),
    createElement('koyuki-operation', { name: 'approve', onExecute: null }),
  ]) {
    const root = createServerRoot({ onError: () => {} });
    try {
      await root.renderAsync(createElement('koyuki-operation', { name: 'approve', onExecute: () => ++calls }));
      await assert.rejects(root.renderAsync(element), /Operation/);
    } finally { await root.unmountAsync(); }
  }
  assert.equal(calls, 0);
});

test('handler rejection stays an execute rejection, separate from React error reporting', async () => {
  const reported: unknown[] = [];
  const root = createServerRoot({ onError: error => { reported.push(error); } });
  const failure = new Error('Handler failed');
  const operation = defineServerOperation<void, Promise<never>>('expense.fail.v1');
  try {
    await root.renderAsync(createElement(operation.Component, { onExecute: async () => { throw failure; } }));
    await assert.rejects(root.execute(operation, undefined), error => error === failure);
    assert.deepEqual(reported, []);
  } finally { await root.unmountAsync(); }
});

test('async registration rejects duplicate active names before handlers and supports a corrected tree', async () => {
  let calls = 0;
  const first = defineServerOperation<void, number>('expense.approve.v1');
  const second = defineServerOperation<void, number>('expense.approve.v1');
  const root = createServerRoot();
  try {
    const valid = createElement(first.Component, { onExecute: () => ++calls });
    await assert.rejects(root.renderAsync(createElement(Fragment, null, valid,
      createElement(second.Component, { onExecute: () => ++calls }))), /Duplicate operation: expense.approve.v1/);
    assert.equal(calls, 0);
    await assert.rejects(root.execute(first, undefined), /Duplicate operation/);
    assert.equal(calls, 0);
    await root.renderAsync(valid);
    assert.equal(await root.execute(first, undefined), 1);
  } finally { await root.unmountAsync(); }
});

test('callback registration reports duplicate names without invoking its success callback or handlers', async () => {
  let calls = 0, commits = 0;
  const errors: unknown[] = [];
  let reported: (() => void) | undefined;
  const report = new Promise<void>(resolve => { reported = resolve; });
  const root = createServerRoot({ onError: error => { errors.push(error); reported?.(); } });
  try {
    root.render(createElement(Fragment, null,
      createElement(ServerOperation, { name: 'same', onExecute: () => ++calls }),
      createElement(ServerOperation, { name: 'same', onExecute: () => ++calls })), () => { commits++; });
    await report;
    assert.match(String(errors[0]), /Duplicate operation: same/);
    assert.equal(errors.length, 1);
    assert.equal(commits, 0);
    assert.equal(calls, 0);
  } finally { await root.unmountAsync(); }
});

test('typed execution rejects names while the explicit name boundary remains unknown', async () => {
  const operation = defineServerOperation<number, number>('typed');
  const root = createServerRoot();
  let calls = 0;
  try {
    await root.renderAsync(createElement(operation.Component, { onExecute: n => { calls++; return n + 1; } }));
    if (false) {
      // @ts-expect-error ordinary execution requires a shared declaration
      root.execute('typed', 1);
      // @ts-expect-error typed input cannot fall back to the name overload
      root.execute(operation, 'wrong');
      // @ts-expect-error external name dispatch deliberately does not infer a result
      const value: number = await root.executeByName('typed', 1);
      void value;
    }
    await assert.rejects(Reflect.apply(root.execute, root, ['typed', 1]), /requires an operation declaration/);
    assert.equal(calls, 0);
    assert.equal(await root.execute(operation, 1), 2);
    const untyped: unknown = await root.executeByName('typed', 2);
    assert.equal(untyped, 3);
    assert.equal(calls, 2);
  } finally { await root.unmountAsync(); }
});


test('operation aliases retain exact input and output contracts', async () => {
  const number = defineServerOperation<number, number>('variance.number');
  const unknown = defineServerOperation<number, unknown>('variance.unknown');
  const alias: ServerOperationDefinition<number, number> = number;
  if (false) {
    // @ts-expect-error an alias must not let strings reach a numeric handler
    const widened: ServerOperationDefinition<unknown, number> = number;
    // @ts-expect-error an unknown result cannot be promised as a number
    const narrowed: ServerOperationDefinition<number, number> = unknown;
    void widened; void narrowed;
  }
  const root = createServerRoot();
  try {
    await root.renderAsync(createElement(number.Component, {onExecute: n => n + 1}));
    const result: number = await root.execute(alias, 1);
    assert.equal(result, 2);
  } finally { await root.unmountAsync(); }
});
