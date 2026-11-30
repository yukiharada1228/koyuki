import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, createContext, useContext, useState, useEffect, StrictMode, Suspense, use } from 'react';
import { createServerRoot, ServerOperation } from '../packages/koyuki/src/react-server.js';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

test('real React state, Context, current closures and effect cleanup', async () => {
  const actor = createContext('anonymous');
  const events: string[] = [];
  function Service() {
    const name = useContext(actor);
    const [count, setCount] = useState(0);
    useEffect(() => {
      events.push(`setup:${count}`);
      return () => { events.push(`cleanup:${count}`); };
    }, [count]);
    return h(ServerOperation, { name: 'approve', onExecute: () => {
      setCount(value => value + 1);
      return `${name}:${count}`;
    } });
  }
  const root = createServerRoot();
  await act(async () => root.render(h(actor.Provider, { value: 'manager' }, h(Service))));
  assert.deepEqual(events, ['setup:0']);
  await act(async () => assert.equal(await root.executeByName('approve', null), 'manager:0'));
  assert.deepEqual(events, ['setup:0', 'cleanup:0', 'setup:1']);
  await act(async () => assert.equal(await root.executeByName('approve', null), 'manager:1'));
  await act(async () => root.unmount());
  assert.equal(events.at(-1), 'cleanup:2');
  await assert.rejects(root.executeByName('approve', null), /unmounted/);
});

test('conditional operations, keyed identity and root isolation', async () => {
  function Counter({ name }: { name: string }) {
    const [count, setCount] = useState(0);
    return h(ServerOperation, { name, onExecute: () => { setCount(n => n + 1); return count; } });
  }
  const a = createServerRoot();
  const b = createServerRoot();
  await act(async () => {
    a.render([h(Counter, { key: 'a', name: 'a' }), h(Counter, { key: 'b', name: 'b' })]);
    b.render(h(Counter, { name: 'a' }));
  });
  await act(async () => assert.equal(await a.executeByName('a', null), 0));
  await act(async () => a.render([h(Counter, { key: 'b', name: 'b' }), h(Counter, { key: 'a', name: 'a' })]));
  await act(async () => assert.equal(await a.executeByName('a', null), 1));
  await act(async () => assert.equal(await b.executeByName('a', null), 0));
  await act(async () => a.render(null));
  assert.deepEqual(a.listOperations(), []);
  await assert.rejects(a.executeByName('a', null), /Unknown operation/);
  await act(async () => { a.unmount(); b.unmount(); });
});

test('StrictMode replays effects but never executes business handlers on render', async () => {
  let calls = 0;
  const events: string[] = [];
  function Service() {
    useEffect(() => { events.push('setup'); return () => { events.push('cleanup'); }; }, []);
    return h(ServerOperation, { name: 'save', onExecute: () => ++calls });
  }
  const root = createServerRoot();
  await act(async () => root.render(h(StrictMode, null, h(Service))));
  assert.deepEqual(events, ['setup', 'cleanup', 'setup']);
  assert.equal(calls, 0);
  assert.equal(await root.executeByName('save', null), 1);
  await act(async () => root.unmount());
  assert.equal(events.at(-1), 'cleanup');
});

test('Suspense exposes only committed operations', async () => {
  let resolve!: (value: string) => void;
  const pending = new Promise<string>(done => { resolve = done; });
  function Service() {
    const value = use(pending);
    return h(ServerOperation, { name: 'ready', onExecute: () => value });
  }
  const root = createServerRoot();
  await act(async () => root.render(h(Suspense, { fallback: null }, h(Service))));
  assert.deepEqual(root.listOperations(), []);
  await act(async () => resolve('loaded'));
  assert.equal(await root.executeByName('ready', null), 'loaded');
  await act(async () => root.unmount());
});

test('typed operation identities and business failures preserve the Effect execution boundary', async () => {
  const { defineServerOperation } = await import('../packages/koyuki/src/react-server.js');
  const { defineUseCase, ok, err, step } = await import('../packages/koyuki/src/index.js');
  let saves = 0;
  const action = defineUseCase({ operation: 'approve',
    load: async (n: number) => ok(n),
    transition: {
      validate: step('validate', (n: number) => n > 0 ? ok(n) : err('Invalid' as const)),
      require: [] as const,
      evolve: step('approve', (n: number) => ok(n + 1)),
    },
    save: async (n: number) => { saves++; return ok(n); },
  });
  const approve = defineServerOperation<number, ReturnType<typeof action.runDetailed>>('approve');
  function Service() { return h(approve.Component, { onExecute: action.runDetailed }); }
  const root = createServerRoot();
  await act(async () => root.render(h(Service)));
  assert.equal(saves, 0);
  const rejected = await root.execute(approve, -1);
  assert.deepEqual(rejected.result, { ok: false, error: 'Invalid' });
  assert.equal(saves, 0);
  const accepted = await root.execute(approve, 1);
  assert.deepEqual(accepted.result, { ok: true, value: 2 });
  assert.equal(saves, 1);
  assert(accepted.trace.length > 0);
  // Type checks for the public identity contract, without invoking invalid requests.
  if (false) {
    // @ts-expect-error a numeric operation rejects string input
    await root.execute(approve, 'wrong');
    // @ts-expect-error report success values retain their numeric type
    const wrong: string = accepted.result.ok ? accepted.result.value : '';
    void wrong;
  }
  await act(async () => root.unmount());
});

test('typed identities cannot dispatch a different declaration with the same name', async () => {
  const { defineServerOperation } = await import('../packages/koyuki/src/react-server.js');
  const numbers = defineServerOperation<number, number>('same');
  const strings = defineServerOperation<string, string>('same');
  const root = createServerRoot();
  await act(async () => root.render(h(numbers.Component, { onExecute: n => n + 1 })));
  assert.equal(await root.execute(numbers, 1), 2);
  await assert.rejects(root.execute(strings, 'a'), /identity mismatch/);
  await act(async () => root.unmount());
});

test('uncaught rendering errors reject async startup instead of leaving it pending', async () => {
  // React act intercepts uncaught errors before the host callback. Exercise the real service path.
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
  try {
    const errors: unknown[] = [];
    const root = createServerRoot({ onError: error => { errors.push(error); } });
    const fault = new Error('startup failed');
    function Broken(): never { throw fault; }
    await assert.rejects(root.renderAsync(h(Broken)), /startup failed/);
    assert.deepEqual(errors, [fault]);
    const cleanup = root.unmountAsync();
    await cleanup;
    assert.equal(root.unmountAsync(), cleanup);
  } finally {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  }
});

test('Activity removes hidden services from dispatch and preserves React state when restored', async () => {
  const { Activity } = await import('react');
  const events: string[] = [];
  function Service() {
    const [count, setCount] = useState(0);
    useEffect(() => { events.push('setup'); return () => { events.push('cleanup'); }; }, []);
    return h(ServerOperation, { name: 'count', onExecute: () => { setCount(n => n + 1); return count; } });
  }
  const root = createServerRoot();
  await act(async () => root.render(h(Activity, { mode: 'visible', children: h(Service) })));
  await act(async () => assert.equal(await root.executeByName('count', null), 0));
  await act(async () => root.render(h(Activity, { mode: 'hidden', children: h(Service) })));
  assert.deepEqual(root.listOperations(), []);
  await assert.rejects(root.executeByName('count', null), /Unknown operation/);
  assert.deepEqual(events, ['setup', 'cleanup']);
  await act(async () => root.render(h(Activity, { mode: 'visible', children: h(Service) })));
  await act(async () => assert.equal(await root.executeByName('count', null), 1));
  assert.deepEqual(events, ['setup', 'cleanup', 'setup']);
  await act(async () => root.unmount());
});

test('unmount rejects new dispatches while an already accepted operation keeps its result', async () => {
  let finish!: (value: string) => void;
  const pending = new Promise<string>(resolve => { finish = resolve; });
  const root = createServerRoot();
  await act(async () => root.render(h(ServerOperation, { name: 'save', onExecute: () => pending })));
  const started = root.executeByName('save', null);
  await act(async () => root.unmount());
  await assert.rejects(root.executeByName('save', null), /unmounted/);
  finish('committed');
  assert.equal(await started, 'committed');
});

test('in-flight execution retains its actor closure across a committed provider update', async () => {
  const Actor = createContext('anonymous');
  let release: () => void = () => { throw new Error('Gate not initialized'); };
  const gate = new Promise<void>(resolve => { release = resolve; });
  const seen: string[] = [];
  function Service() {
    const actor = useContext(Actor);
    return h(ServerOperation, { name: 'approve', onExecute: async (input: unknown) => {
      if (input === 'wait') await gate;
      seen.push(actor);
      return actor;
    } });
  }
  const root = createServerRoot();
  try {
    await act(async () => root.render(h(Actor.Provider, { value: 'actor-a' }, h(Service))));
    const first = root.executeByName('approve', 'wait');
    await act(async () => root.render(h(Actor.Provider, { value: 'actor-b' }, h(Service))));
    assert.equal(await root.executeByName('approve', 'now'), 'actor-b');
    release();
    assert.equal(await first, 'actor-a');
    assert.deepEqual(seen, ['actor-b', 'actor-a']);
  } finally {
    release();
    await act(async () => root.unmount());
  }
});
