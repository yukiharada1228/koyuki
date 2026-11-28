import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const source = `
import { h, createApplication, defineOperation, Operation } from './src/framework/authoring.ts';
import { ok } from './src/framework/result.ts';
import { createEffectExpenseApp } from './src/experiments/effect-comparison/application.tsx';
import { ActorContext } from './src/experiments/react-business/expense.tsx';
import { replayedApproval } from './src/experiments/react-business/expense-replay.tsx';
globalThis.finished = (async () => {
  let saved = 0, receipt;
  let current = { kind: 'manager', id: 'one', owner: 'owner', amount: 20000, receipt: true, version: 2 };
  const repository = {
    read: () => ok(current),
    load: async (input, actor) => ok({ input, actor, current }),
    receipt: () => ok(receipt ? { kind: 'found', value: receipt } : { kind: 'missing' }),
    saveRequest: async (_identity, change) => { saved++; current = change.next; receipt = current; return ok({ kind: 'committed', value: current }); }
  };
  const template = createEffectExpenseApp(repository);
  const app = template.scope(children => h(ActorContext.Provider, { value: { id: 'boss', active: true, role: 'manager' } }, children));
  const input = { requestId: 'approval', input: { id: 'one', expectedVersion: 2 } };
  const result = await app.executeDetailed(replayedApproval, input);
  const replay = await app.execute(replayedApproval, input);
  if (!result.result.ok || result.result.value.kind !== 'committed' || !result.attempt.trace.some(row => row.step === 'approve') || !replay.ok || replay.value.kind !== 'replayed' || saved !== 1) throw Error('PortableEffectFailed');
  let release, entered;
  const waiting = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  const writes = [];
  const simple = defineOperation('portable.cancel', () => ({
    load: async input => { if (input === 'A') { entered(); await waiting; } return ok(input); },
    execute: value => ok(value), save: async value => { writes.push(value); return ok(value); },
  }));
  const controlled = createApplication(h(Operation, { operation: simple }), {});
  const controller = new AbortController();
  const a = controlled.executeDetailed(simple, 'A', undefined, { signal: controller.signal }).then(() => { throw Error('CancellationMissing'); }, error => { if(error.name !== 'ExecutionAborted' || error.commitMayHaveCompleted) throw error; });
  await started;
  const b = await controlled.execute(simple, 'B'); controller.abort(); await a; release();
  if (!b.ok || b.value !== 'B' || writes.join(',') !== 'B') throw Error('PortableCancellationIsolationFailed');
  return 'Effect engine: browser bundle retained JSX, trace, replay and per-request cancellation without Node globals.';
})();`;
const bundle = await build({ stdin: { contents: source, resolveDir: root, sourcefile: 'effect-engine-portable.ts' }, bundle: true, platform: 'browser', format: 'iife', write: false, jsxFactory: 'h', metafile: true });
const imports = Object.values(bundle.metafile.outputs).flatMap(output => output.imports);
assert.equal(imports.length, 0);
const context = { crypto: globalThis.crypto, structuredClone, performance, TextEncoder, TextDecoder, AbortController, AbortSignal, setTimeout, clearTimeout, queueMicrotask, console };
runInNewContext(bundle.outputFiles[0].text, context, { timeout: 10000 });
console.log(await context.finished);
