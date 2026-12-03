import test from 'node:test';
import assert from 'node:assert/strict';
import { observeOperation, workflow, bindMutation, defineAction, process, withReplay, ok, err, type ExecutionEvent, type Result, type Execution } from '../packages/koyuki/src/index.js';

function fixture() {
  const calls: string[] = [];
  const flow = workflow('validate', (n: number): Result<number, 'Invalid'> => n < 0 ? err('Invalid') : ok(n))
    .branch('route', n => n > 0, { yes: workflow('positive', (n: number) => ok(n + 1)), no: workflow('zero', (n: number) => ok(n)) });
  const mutation = bindMutation({ operation: 'save', workflow: flow, save: async (n: number) => { calls.push('save'); return ok(n); } });
  const source = defineAction({ loadName: 'load', load: async (n: number) => { calls.push('load'); return ok(n); }, mutation });
  return { calls, source, traced: observeOperation({ name: 'counter.change.v1' }, source) };
}

test('one execution correlates load, rules, selected branch and save without re-executing', async () => {
  const f = fixture(), events: ExecutionEvent[] = [];
  f.traced.subscribe(event => { events.push(event); });
  const report = await f.traced.runDetailed(1, { executionId: 'request-1', parentSpanId: 'http-span' });
  assert.deepEqual(report.result, ok(2)); assert.deepEqual(f.calls, ['load', 'save']);
  const starts = events.filter(event => event.kind === 'started');
  assert(starts.some(event => event.step === 'route:yes'));
  assert(starts.some(event => event.step === 'positive')); assert(!starts.some(event => event.step === 'zero'));
  assert(starts.some(event => event.step === 'validate')); assert(starts.some(event => event.step === 'save'));
  assert.equal(starts[0]?.parentSpanId, 'http-span');
  const ids = new Set(starts.map(event => event.spanId)); assert.equal(ids.size, starts.length);
  assert.equal(starts.find(event => event.step === 'positive')?.parentSpanId, starts.find(event => event.step === 'route')?.spanId);
  for (const event of events) {
    assert.equal(event.executionId, 'request-1'); assert.equal(event.operation, 'counter.change.v1'); assert(Object.isFrozen(event));
    if (event.parentSpanId !== 'http-span') assert(ids.has(event.parentSpanId ?? ''));
    if (event.kind === 'completed') assert(event.durationMs >= 0 && Number.isFinite(event.durationMs));
  }
  assert.equal(events.filter(event => event.kind === 'completed').length, starts.length);
  const control = fixture(); assert.deepEqual(await control.source.runDetailed(1), report); assert.deepEqual(control.calls, f.calls);
});

test('duplicate display names have distinct execution spans and failed Result identity is retained', async () => {
  const failure = err({ kind: 'Denied' as const });
  const source = process<number>().through(workflow('same', (n: number) => ok(n)).then('same', n => ok(n)))
    .effect('same', async () => failure);
  const traced = observeOperation({ name: 'same.v1' }, source), events: ExecutionEvent[] = [];
  traced.subscribe(event => { events.push(event); });
  assert.equal(await traced.run(1, { executionId: 'distinct' }), failure);
  const starts = events.filter(event => event.kind === 'started' && event.step === 'same');
  assert.equal(starts.length, 3); assert.equal(new Set(starts.map(event => event.spanId)).size, 3);
});

test('business failure and unexpected defects retain their result/exception identity', async () => {
  const f = fixture(), events: ExecutionEvent[] = []; f.traced.subscribe(event => { events.push(event); });
  assert.deepEqual(await f.traced.run(-1, { executionId: 'denied' }), err('Invalid'));
  assert.deepEqual(f.calls, ['load']);
  assert(events.some(event => event.kind === 'completed' && event.step === 'validate' && event.status === 'error'));
  const cause = new Error('private failure');
  const source = process<number>().effect('remote', async (): Promise<Result<number, never>> => { throw cause; });
  const broken = observeOperation({ name: 'broken.v1' }, source), failures: ExecutionEvent[] = [];
  broken.subscribe(event => { failures.push(event); });
  await assert.rejects(broken.run(1, { executionId: 'defect' }), error => error === cause);
  assert(failures.some(event => event.kind === 'completed' && event.step === 'remote' && event.status === 'defect'));
  assert(!JSON.stringify(failures).includes('private failure'));
});

test('events arrive during IO; rejected observers and unsubscribe cannot change the committed result', async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let entered!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const original = ok({ token: 'private-token', actor: 'private-actor' });
  let calls = 0;
  const source = process<void>().effect('save', async () => { calls++; entered(); await gate; return original; });
  const traced = observeOperation({ name: 'save.v1' }, source), events: ExecutionEvent[] = [];
  const unsubscribe = traced.subscribe(event => { events.push(event); });
  traced.subscribe(() => { throw new Error('sink failed'); });
  traced.subscribe(async () => { throw new Error('async sink failed'); });
  const running = traced.run(undefined, { executionId: 'live' }); await started;
  assert(events.some(event => event.step === 'save' && event.kind === 'started'));
  assert(!events.some(event => event.step === 'save' && event.kind === 'completed'));
  const count = events.length; unsubscribe(); release();
  assert.equal(await running, original); assert.equal(calls, 1); assert.equal(events.length, count);
  assert(!JSON.stringify(events).includes('private-'));
});

test('concurrent executions retain independent IDs, parents and values', async () => {
  const source = process<number>().effect('read', async n => { await Promise.resolve(); return ok(n); });
  const traced = observeOperation({ name: 'read.v1' }, source), events: ExecutionEvent[] = [];
  traced.subscribe(event => { events.push(event); });
  const results = await Promise.all([traced.run(1, { executionId: 'a' }), traced.run(2, { executionId: 'b' })]);
  assert.deepEqual(results, [ok(1), ok(2)]);
  for (const event of events) {
    assert(event.spanId.startsWith(event.executionId + ':'));
    if (event.parentSpanId) assert(event.parentSpanId.startsWith(event.executionId + ':'));
  }
});

test('replay events contain internal rules only on the one committed attempt', async () => {
  let saved: number | undefined, commits = 0;
  const command = process<number>().through(workflow('check', (n: number) => ok(n))).effect('commit', async n => {
    commits++; saved = n; return ok<Execution<number>>({ kind: 'committed', value: n });
  });
  const replay = withReplay(command, { lookup: () => ok(saved === undefined ? { kind: 'missing' as const } : { kind: 'found' as const, value: saved }), resolveAfter: () => false });
  const traced = observeOperation({ name: 'persist.v1' }, replay), events: ExecutionEvent[] = [];
  traced.subscribe(event => { events.push(event); });
  assert.deepEqual((await traced.runDetailed(1, { executionId: 'first' })).result, ok({ kind: 'committed', value: 1 }));
  assert.deepEqual((await traced.runDetailed(1, { executionId: 'again' })).result, ok({ kind: 'replayed', value: 1 }));
  assert.equal(commits, 1);
  assert(events.some(event => event.executionId === 'first' && event.step === 'check'));
  assert(!events.some(event => event.executionId === 'again' && event.step === 'check'));
});

test('invalid identities fail before IO and opaque handlers only have an operation span', async () => {
  let calls = 0;
  const report = { result: ok(1) };
  const traced = observeOperation({ name: 'opaque.v1' }, { runDetailed: async (_input: number) => { calls++; return report; } });
  await assert.rejects(traced.run(1, { executionId: ' ' }), /identity/); assert.equal(calls, 0);
  const events: ExecutionEvent[] = []; traced.subscribe(event => { events.push(event); });
  assert.equal(await traced.runDetailed(1, { executionId: 'valid' }), report);
  assert.equal(events.length, 2); assert(events.every(event => event.phase === 'operation'));
  if (false) {
    // @ts-expect-error operation input remains number
    traced.run('bad', { executionId: 'id' });
    // @ts-expect-error successful output remains number
    const wrong: Result<string, never> = await traced.run(1, { executionId: 'id' });
    void wrong;
  }
});
