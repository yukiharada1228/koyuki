import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
mkdirSync(join(root, 'artifacts'), {recursive:true});
const directory = mkdtempSync(join(root, 'artifacts/react-workers-package-'));
writeFileSync(join(root, 'artifacts/react-workers-package-current.txt'), directory + '\n');
function run(command, args, label, cwd = directory) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, maxBuffer: 20 * 1024 * 1024 });
  writeFileSync(join(directory, label + '.log'), (result.stdout || '') + (result.stderr || ''));
  if (result.status !== 0) throw Error(label + ' failed; see ' + join(directory, label + '.log'));
  return result.stdout;
}
const wrangler = join(directory, 'node_modules/wrangler/bin/wrangler.js');
const compiler = join(directory, 'node_modules/typescript/bin/tsc');
const results = { directory, typeChecks: [], runtime: [] };
try {
  run('npm', ['run', 'build'], 'build', root);
  const packed = JSON.parse(run('npm', ['pack', ...(process.env.KOYUKI_PACKAGE_SPEC ? [process.env.KOYUKI_PACKAGE_SPEC] : []), '--ignore-scripts', '--json', '--pack-destination', directory], 'pack', root))[0];
  writeFileSync(join(directory, 'package.json'), JSON.stringify({ private: true, type: 'module',
    dependencies: { koyuki: 'file:./' + packed.filename, valibot: '1.5.0' },
    devDependencies: { wrangler: '4.169.1', '@cloudflare/workers-types': '5.20261129.1', typescript: '7.0.2',
      react: JSON.parse(readFileSync(join(root, 'node_modules/react/package.json'))).version,
      '@types/react': JSON.parse(readFileSync(join(root, 'node_modules/@types/react/package.json'))).version },
  }, null, 2));
  for (const file of ['public-api.tsx', 'public-types.tsx', 'worker.ts', 'd1-contracts.ts', 'd1-faults.sql', 'wrangler.jsonc'])
    copyFileSync(join(root, 'scripts/fixtures/react-workers', file), join(directory, file));
  mkdirSync(join(directory, 'expenses'));
  for (const file of ['domain.ts', 'application.tsx', 'ports.ts', 'repository.ts', 'lesson.ts', 'verify.ts'])
    copyFileSync(join(root, 'examples/react-server-expenses', file), join(directory, 'expenses', file));
  mkdirSync(join(directory, 'expenses/d1'));
  for (const file of ['repository.ts', 'schema.sql'])
    copyFileSync(join(root, 'examples/react-server-expenses/d1', file), join(directory, 'expenses/d1', file));
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund'], 'install');
  run(process.execPath, [wrangler, 'types', 'worker-configuration.d.ts'], 'generated-types');
  run(process.execPath, [wrangler, 'types', 'worker-env.d.ts', '--include-runtime=false'], 'generated-env');
  run(process.execPath, [wrangler, 'd1', 'execute', 'DB', '--local', '--file', 'expenses/d1/schema.sql'], 'd1-schema');
  run(process.execPath, [wrangler, 'd1', 'execute', 'DB', '--local', '--file', 'd1-faults.sql'], 'd1-test-faults');
  const sources = ['worker.ts', 'public-api.tsx', 'public-types.tsx', 'd1-contracts.ts', 'expenses/**/*.ts', 'expenses/**/*.tsx'];
  const config = { compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', lib: ['ES2022'],
    types: ['@cloudflare/workers-types'], strict: true, skipLibCheck: false, jsx: 'react-jsx', jsxImportSource: 'react',
    declaration: true, emitDeclarationOnly: true, outDir: 'declarations' },
    include: [...sources, 'worker-env.d.ts'] };
  writeFileSync(join(directory, 'tsconfig.json'), JSON.stringify(config, null, 2));
  writeFileSync(join(directory, 'declaration-client.ts'), `import {createServerRoot} from 'koyuki/react-server';
import {operation} from './declarations/public-api.js';import type {Result} from 'koyuki/core';
export async function consume(root:ReturnType<typeof createServerRoot>){if(false){
// @ts-expect-error generated declarations retain the operation's input
root.execute(operation,'wrong');
}const report=await root.execute(operation,2);const exact:Result<{actor:string;value:number},'Invalid'>=report.result;return exact;}`);
  writeFileSync(join(directory, 'tsconfig.client.json'), JSON.stringify({ extends: './tsconfig.json',
    compilerOptions: { noEmit: true, declaration: false, emitDeclarationOnly: false }, include: ['declaration-client.ts'] }));
  writeFileSync(join(directory, 'tsconfig.runtime.json'), JSON.stringify({ ...config,
    compilerOptions: { ...config.compilerOptions, types: [], noEmit: true, declaration: false, emitDeclarationOnly: false },
    include: [...sources, 'worker-configuration.d.ts'] }));
  for (const version of ['7.0.2', '6.0.3']) {
    if (version.startsWith('6')) run('npm', ['install', '--save-dev', 'typescript@' + version, '--ignore-scripts', '--no-audit', '--no-fund'], 'install-ts6');
    run(process.execPath, [compiler, '-p', 'tsconfig.json'], 'types-' + version);
    run(process.execPath, [compiler, '-p', 'tsconfig.client.json'], 'declaration-client-' + version);
    run(process.execPath, [compiler, '-p', 'tsconfig.runtime.json'], 'generated-runtime-' + version);
    const files = run(process.execPath, [compiler, '-p', 'tsconfig.runtime.json', '--listFilesOnly'], 'type-files-' + version).split('\n');
    assert(!files.some(file => /\/typescript\/lib\/lib\.dom(?:\.iterable)?\.d\.ts$/.test(file)), 'DOM library must not be added');
    assert(!files.some(file => /\/node_modules\/@types\/node\//.test(file)), 'Node global types must not be added');
    results.typeChecks.push({ version, workersOnly: true, declarations: true, emittedConsumer: true, generatedRuntime: true,
      reactStubs: files.some(file => /\/@types\/react\/global\.d\.ts$/.test(file)),
      effectDeclarations: files.filter(file => /\/node_modules\/effect\//.test(file)).length });
  }
  const baseConfig = JSON.parse(readFileSync(join(directory, 'wrangler.jsonc')));
  assert(!baseConfig.compatibility_flags.includes('nodejs_compat'));
  assert(baseConfig.compatibility_flags.includes('no_nodejs_compat'), 'Recent compatibility dates require explicitly disabling Node');
  assert(baseConfig.compatibility_flags.includes('no_nodejs_compat_v2'), 'The v2 compatibility feature must be disabled separately');
  assert(baseConfig.d1_databases.every(binding => binding.remote === false), 'Only local databases may be used');
  for (const mode of ['development', 'production']) {
    const name = 'wrangler.' + mode + '.jsonc';
    writeFileSync(join(directory, name), JSON.stringify({ ...baseConfig, define: { 'process.env.NODE_ENV': JSON.stringify(mode) } }, null, 2));
    for (const phase of ['contracts', 'reconnect']) {
    const child = spawn(process.execPath, [wrangler, 'dev', '--config', name, '--local', '--port', '0', '--inspector-port', '0', '--show-interactive-dev-session=false'],
      { cwd: directory, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'] });
    const exited = once(child, 'exit');
    let output = '';
    try {
      const address = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error('Wrangler readiness timeout')), 30000);
        const receive = data => { output += String(data); const match = output.match(/Ready on (http:\/\/[^\s]+)/); if (match) { clearTimeout(timeout); resolve(match[1]); } };
        child.stdout.on('data', receive); child.stderr.on('data', receive);
        child.once('error', error => { clearTimeout(timeout); reject(error); });
        child.once('exit', code => { clearTimeout(timeout); reject(Error('Wrangler exited before ready: ' + code)); });
      });
      if (phase === 'reconnect') {
        const response = await fetch(address + '/d1/recover?scope=' + mode, { signal: AbortSignal.timeout(15000) });
        const text = await response.text();
        assert.equal(response.status, 200, text);
        const recovered = JSON.parse(text);
        assert.deepEqual(recovered, { replayed: true, loads: 0, saves: 0, receipt: { receipts: 1, outbox: 1, delivered: 1 } });
        results.runtime.find(item => item.mode === mode).d1Reconnect = recovered;
        continue;
      }
      const runs = [];
      for (let wave = 0; wave < 3; wave++) {
        const batch = await Promise.all(Array.from({ length: 8 }, (_, index) => mode + '-' + wave + '-' + index).map(async (actor, index) => {
          const value = wave * 8 + index + 1;
          const response = await fetch(address + '/?actor=' + actor + '&value=' + value, { signal: AbortSignal.timeout(15000) });
          return { actor, value, status: response.status, body: await response.text() };
        }));
        writeFileSync(join(directory, mode + '-wave-' + wave + '.json'), JSON.stringify(batch, null, 2));
        for (const { actor, value, status, body } of batch) {
          assert.equal(status, 200, body);
          const result = JSON.parse(body);
          assert.equal(result.probe, 'koyuki-react-workers');
          assert.deepEqual(result.accepted.result, { ok: true, value: { actor, value } });
          assert.deepEqual(result.rejected.result, { ok: false, error: 'Invalid' });
          assert.equal(result.counters.saves, 1);
          assert.deepEqual(result.counters.events, ['setup:' + actor, 'cleanup:' + actor]);
          assert.deepEqual(result.accepted.trace.map(step => step.step), ['positive', 'save']);
          assert.equal(result.accepted.observations.length, 2);
          assert.deepEqual(result.accepted.observations.map(step => step.input), [value, value]);
          assert.deepEqual(result.nodeGlobals, { process: 'undefined', Buffer: 'undefined' });
          runs.push({ actor, value, started: result.started, ended: result.ended });
        }
        const intervals = batch.map(item => JSON.parse(item.body));
        assert(intervals.some((a, i) => intervals.some((b, j) => i !== j && a.started < b.ended && b.started < a.ended)), 'HTTP requests must actually overlap');
      }
      const expenseResponse = await fetch(address + '/expenses', { signal: AbortSignal.timeout(15000) });
      const expenseText = await expenseResponse.text();
      assert.equal(expenseResponse.status, 200, expenseText);
      assert.deepEqual(JSON.parse(expenseText), { saves: 4, delivered: 4, approved: 'approved', withdrawn: 'withdrawn' });
      const d1Response = await fetch(address + '/d1?scope=' + mode, { signal: AbortSignal.timeout(30000) });
      const d1Text = await d1Response.text();
      writeFileSync(join(directory, mode + '-d1.json'), d1Text);
      assert.equal(d1Response.status, 200, d1Text);
      const d1 = JSON.parse(d1Text);
      assert.equal(d1.checks.length, 12);
      assert.equal(d1.needsReconnect, true);
      assert.equal(d1.httpRaceReady, true);
      const raced = await Promise.all(['owner', 'manager'].map(async who => {
        const response = await fetch(address + '/d1/race?scope=' + mode + '&who=' + who, { signal: AbortSignal.timeout(15000) });
        const text = await response.text(); assert.equal(response.status, 200, text);
        return { who, report: JSON.parse(text) };
      }));
      assert.equal(raced.filter(item => item.report.ok).length, 1);
      for (const item of raced) {
        if (item.report.ok) assert.equal(item.report.by, mode + '-' + item.who);
        else assert(['Conflict', 'InvalidState'].includes(item.report.error));
      }
      const raceStateResponse = await fetch(address + '/d1/race-state?scope=' + mode);
      assert.equal(raceStateResponse.status, 200);
      assert.deepEqual(await raceStateResponse.json(), { version: 3, receipts: 1 });
      writeFileSync(join(directory, mode + '-d1-http-race.json'), JSON.stringify(raced, null, 2));
      results.runtime.push({ mode, concurrentRequests: runs.length, effectCleanup: true, trace: true, capture: true, actorIsolation: true, nodeCompatibility: false, expenseLesson: true, d1: d1.checks, d1HttpRace: true, runs });
    } finally {
      child.kill('SIGINT');
      await exited;
      writeFileSync(join(directory, mode + '-' + phase + '-workerd.log'), output);
    }
    }
  }
  results.versions = Object.fromEntries(['koyuki', 'react', 'react-reconciler', 'wrangler', 'miniflare', 'workerd', '@cloudflare/workers-types'].map(name =>
    [name, JSON.parse(readFileSync(join(directory, 'node_modules', name, 'package.json'))).version]));
  writeFileSync(join(directory, 'results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify({ directory, typeChecks: results.typeChecks, runtime: results.runtime.map(({ runs, ...summary }) => summary), versions: results.versions }, null, 2));
} catch (error) {
  writeFileSync(join(directory, 'failure.json'), JSON.stringify({ error: String(error), results }, null, 2));
  throw error;
} finally { console.log('Preserved Workers consumer and evidence:', directory); }
