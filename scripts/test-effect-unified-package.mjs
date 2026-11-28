import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';
const root = resolve(import.meta.dirname, '..');
const temp = mkdtempSync(join(tmpdir(), 'koyuki-effect-public-'));
function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  assert.equal(result.status, 0, `${command} ${args.join(' ')}\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}
console.log(`Unified Effect package verification workspace: ${temp}`);
run('npm', ['run', 'build']);
const core = JSON.parse(run('npm', ['pack', '--ignore-scripts', '--pack-destination', temp, '--json']))[0];
const consumer = join(temp, 'consumer'); mkdirSync(consumer);
writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies: { koyuki: `file:${join(temp, core.filename)}` }, devDependencies: { typescript: '7.0.2', tsx: '4.23.15', '@types/node': 'latest' } }));
run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund'], consumer);
// Preserve fixtures and tests verbatim except module specifiers. No framework sources.
cpSync(join(root, 'src'), join(consumer, 'fixtures'), { recursive: true, filter: path => path !== join(root, 'src/framework') });
function rewrite(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) rewrite(path);
    else if (/\.tsx?$/.test(path)) {
      let text = readFileSync(path, 'utf8');
      text = text.replace(/(['"])(?:\.\.\/|\.\/)+(?:framework\/)(index|result|authoring)\.js\1/g, (_all, quote, name) => `${quote}${name === 'authoring' ? 'koyuki/experimental' : 'koyuki'}${quote}`);
      writeFileSync(path, text);
    }
  }
}
rewrite(join(consumer, 'fixtures'));
const control = readFileSync(join(root, 'scripts/fixtures/request-cancellation-contracts.tsx'), 'utf8');
writeFileSync(join(consumer, 'controls.tsx'), control);
const entries = ['fixtures/effect-engine.test.tsx', 'fixtures/effect-cancellation.test.tsx', 'fixtures/effect-comparison.test.tsx', 'fixtures/effect-shipping.test.tsx', 'controls.tsx'];
const config = { compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, noUncheckedIndexedAccess: true, types: ['node'], noEmit: true, jsx: 'react', jsxFactory: 'h', lib: ['ES2022', 'DOM'] }, include: entries };
for (const version of ['7.0.2', '6.0.3']) {
  if (version !== '7.0.2') run('npm', ['install', '--save-dev', `typescript@${version}`, '--ignore-scripts', '--no-audit', '--no-fund'], consumer);
  writeFileSync(join(consumer, 'tsconfig.json'), JSON.stringify(config)); run('npx', ['tsc'], consumer);
  writeFileSync(join(consumer, 'tsconfig.json'), JSON.stringify({ ...config, include: ['controls.tsx', 'fixtures/experiments/effect-comparison/approval.tsx', 'fixtures/experiments/effect-comparison/application.tsx', 'fixtures/shipping/application.tsx', 'fixtures/shipping/memory.ts'], compilerOptions: { ...config.compilerOptions, noEmit: false, declaration: true, emitDeclarationOnly: true, outDir: 'declarations' } })); run('npx', ['tsc'], consumer);
  writeFileSync(join(consumer, 'declaration-client.ts'), `import { app, operation } from './declarations/controls.js';
import type { Result } from 'koyuki';
const exact: Promise<Result<{total: number}, 'Negative' | 'Offline'>> = app.execute(operation, {amount: 1});
// @ts-expect-error Declaration consumers retain input rejection.
app.execute(operation, {amount: 'wrong'});
import { shipment, createShippingApp } from './declarations/fixtures/shipping/application.js';
import { MemoryShipping } from './declarations/fixtures/shipping/memory.js';
const shipping = createShippingApp(new MemoryShipping(), {id:'dispatcher',canShip:true});
const delivery = shipping.execute(shipment, {requestId:'one',input:{orderId:'one',country:'JP',weightGrams:1000}});
// @ts-expect-error Request ID inference survives declaration generation.
shipping.execute(shipment, {requestId:1,input:{orderId:'one',country:'JP',weightGrams:1000}});
void delivery; void exact;`);
  writeFileSync(join(consumer, 'tsconfig.json'), JSON.stringify({ ...config, include: ['declaration-client.ts'] })); run('npx', ['tsc'], consumer);
  console.log(`Installed packages: TypeScript ${version} and declaration emission passed.`);
}
console.log(run('npx', ['tsx', '--test', ...entries.slice(0, -1)], consumer));
console.log(run('npx', ['tsx', 'controls.tsx'], consumer));
const source = `import { createShippingApp, shipment } from './fixtures/shipping/application.tsx';
import { MemoryShipping } from './fixtures/shipping/memory.ts';
import { ok, workflow } from 'koyuki';
import { h, createApplication, defineOperation, Operation } from 'koyuki/experimental';
globalThis.finished = (async () => {
 let saves = 0, released = 0, entered, resume;
 const started = new Promise(r => entered = r), pending = new Promise(r => resume = r);
 const operation = defineOperation('browser.public', () => ({ load: async input => { if(input === 'A') { entered(); await pending; } return ok(input); }, execute: workflow('rule', value => ok(value)), save: async value => { saves++; return ok(value); } }));
 const app = createApplication(h(Operation, {operation}), { scope: {acquire: async () => () => released++} });
 const controller = new AbortController();
 const a = app.execute(operation, 'A', {signal: controller.signal}).then(() => {throw Error('MissingAbort');}, error => {if(error.name !== 'ExecutionAborted') throw error;});
 await started; const b = await app.executeDetailed(operation, 'B', {input: (_,step) => step, result: r => r.ok}); controller.abort(); await a; resume();
 if(!b.result.ok || !b.trace.some(row => row.step === 'rule') || !b.observations.some(row => row.step === 'rule') || saves !== 1 || released !== 2) throw Error('PublicBrowserFailed');
 const shippingRepository = new MemoryShipping(); shippingRepository.orders.set('one',{id:'one',version:1,status:'open',totalYen:10000});
 const shipping = createShippingApp(shippingRepository,{id:'dispatcher',canShip:true});
 const request = {requestId:'browser',input:{orderId:'one',country:'US',weightGrams:1000}};
 const sent = await shipping.execute(shipment,request), replay = await shipping.execute(shipment,request);
 if(!sent.ok || sent.value.kind!=='committed' || !replay.ok || replay.value.kind!=='replayed' || shippingRepository.outbox.length!==1) throw Error('BrowserShippingFailed');
 return 'Installed sole-runtime browser-target VM: trace, capture, cancellation isolation, Scope passed.';
})();`;
const bundle = await build({ stdin: { contents: source, resolveDir: consumer, sourcefile: 'browser.ts' }, bundle: true, platform: 'browser', format: 'iife', write: false, metafile: true });
assert.equal(Object.values(bundle.metafile.outputs).flatMap(output => output.imports).length, 0);
const context = { crypto: globalThis.crypto, structuredClone, performance, TextEncoder, TextDecoder, AbortController, AbortSignal, setTimeout, clearTimeout, queueMicrotask, console };
runInNewContext(bundle.outputFiles[0].text, context, { timeout: 10000 }); console.log(await context.finished);
console.log('Single Koyuki tarball verified with its Effect production dependency; no adapter package, source aliases or private imports.');
