import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
const root = resolve(import.meta.dirname, '..');
const workspace = mkdtempSync(join(tmpdir(), 'koyuki-workers-package-'));
function run(cmd, args, cwd = workspace, expected = 0) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(r.status, expected, `${cmd} ${args.join(' ')}\n${r.stdout}\n${r.stderr}`);
  return r.stdout + r.stderr;
}
console.log(`Workers package workspace: ${workspace}`);
run('npm', ['run', 'build'], root);
const packed = JSON.parse(run('npm', ['pack', '--ignore-scripts', '--pack-destination', workspace, '--json'], root))[0];
writeFileSync(join(workspace, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies: { koyuki: `file:./${packed.filename}` }, devDependencies: { typescript: '7.0.2', '@cloudflare/workers-types': '5.20261128.1', miniflare: '4.20260730.0', wrangler: '4.169.0' } }));
run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund']);
mkdirSync(join(workspace, 'fixtures/shipping'), { recursive: true });
for (const name of ['application.tsx', 'domain.ts', 'feature.ts', 'memory.ts']) {
  const source = readFileSync(join(root, 'src/shipping', name), 'utf8').replaceAll("'../framework/index.js'", "'koyuki'").replaceAll("'../framework/authoring.js'", "'koyuki/experimental'");
  writeFileSync(join(workspace, 'fixtures/shipping', name), source);
}
for (const name of ['worker.ts', 'public-api.tsx']) cpSync(join(root, 'scripts/fixtures/workers', name), join(workspace, name));
const options = { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, noUncheckedIndexedAccess: true, noEmit: true, types: ['@cloudflare/workers-types'], lib: ['ES2022'], jsx: 'react', jsxFactory: 'h', skipLibCheck: false };
const config = join(workspace, 'tsconfig.json');
const compatibility = { date: '2026-11-28', flags: ['no_nodejs_compat', 'no_nodejs_compat_v2'] };
const wranglerConfig = join(workspace, 'wrangler.jsonc');
writeFileSync(wranglerConfig, JSON.stringify({ name: 'koyuki-package-check', main: 'worker.ts', compatibility_date: compatibility.date, compatibility_flags: compatibility.flags }));
console.log(run('node', [join(workspace, 'node_modules/wrangler/bin/wrangler.js'), 'types', '--config', wranglerConfig, join(workspace, 'worker-configuration.d.ts'), '--include-env=false', '--include-main-module=false']));
for (const version of ['7.0.2', '6.0.3']) {
  if (version !== '7.0.2') run('npm', ['install', '--save-dev', `typescript@${version}`, '--ignore-scripts', '--no-audit', '--no-fund']);
  writeFileSync(config, JSON.stringify({ compilerOptions: options, include: ['worker.ts', 'public-api.tsx'] }));
  run('npx', ['tsc']);
  const files = run('npx', ['tsc', '--listFilesOnly']);
  assert(!files.includes('lib.dom.d.ts') && !files.includes('@types/node/') && !files.includes('/effect/dist/'), 'Public declarations must not pull DOM, Node or Effect internals into a Worker consumer');
  writeFileSync(config, JSON.stringify({ compilerOptions: { ...options, noEmit: false, declaration: true, emitDeclarationOnly: true, outDir: 'declarations' }, include: ['public-api.tsx', 'fixtures/shipping/application.tsx'] }));
  run('npx', ['tsc']);
  writeFileSync(join(workspace, 'declaration-client.ts'), `import {makeApp,approval,Actors,action} from './declarations/public-api.js';
import type {Result} from 'koyuki';
const exact: Promise<Result<{amount:number}, 'Negative'>> = makeApp({id:'actor'}).execute(approval,{amount:1});
// @ts-expect-error Generated declarations retain request validation.
makeApp({id:'actor'}).execute(approval,{amount:'wrong'});
// @ts-expect-error Generated Context declarations do not expose runtime services.
Actors.service;
// @ts-expect-error Compiled internals do not leak through generated Action declarations.
action.toEffect;
void exact;`);
  writeFileSync(config, JSON.stringify({ compilerOptions: options, include: ['declaration-client.ts'] }));
  run('npx', ['tsc']);
  const generatedOptions = { ...options, module: 'ESNext', moduleResolution: 'Bundler', types: ['./worker-configuration.d.ts'] };
  writeFileSync(config, JSON.stringify({ compilerOptions: generatedOptions, include: ['worker.ts', 'public-api.tsx', 'declaration-client.ts'] }));
  run('npx', ['tsc']);
  const generatedFiles = run('npx', ['tsc', '--listFilesOnly']);
  assert(!generatedFiles.includes('lib.dom.d.ts') && !generatedFiles.includes('@types/node/') && !generatedFiles.includes('/effect/dist/'), 'Wrangler-generated runtime types must remain DOM/Node/Effect-independent');
  console.log(`Workers-only TS ${version}: public imports, refusals, declaration emit and declaration client passed. No DOM/Node/Effect declaration imports. Wrangler-generated runtime types passed in Bundler mode.`);
}
// Demonstrate the upstream problem still exists; no package/global patch hid it.
writeFileSync(join(workspace, 'upstream-control.ts'), `import type * as Effect from 'effect/Effect'; export type Control = Effect.Effect<number>;`);
writeFileSync(config, JSON.stringify({ compilerOptions: options, include: ['upstream-control.ts'] }));
const control = run('npx', ['tsc'], workspace, 2);
assert(control.includes("Cannot find name 'Storage'") && control.includes("Property 'crypto' does not exist on type 'typeof globalThis'"), control);
console.log('Direct Effect type import still reproduces the upstream Storage/crypto errors; no globals or dependency patches were added.');
const bundle = await build({ entryPoints: [join(workspace, 'worker.ts')], bundle: true, platform: 'browser', format: 'esm', write: false, metafile: true });
assert.equal(Object.values(bundle.metafile.outputs).flatMap(x => x.imports).length, 0);
assert(!Object.keys(bundle.metafile.inputs).some(x => x.includes('/src/framework/')), 'Worker must execute the installed distribution');
const require = createRequire(join(workspace, 'package.json'));
if (!process.argv.includes('--types-only')) {
  const wranglerRequire = createRequire(join(workspace, 'node_modules/wrangler/package.json'));
  for (const [label, platform, date, flags] of [
    ['stable Miniflare', require('miniflare'), '2026-08-06', []],
    ['Wrangler platform', wranglerRequire('miniflare'), compatibility.date, compatibility.flags],
  ]) {
    const legacyOptions = { modules: true, script: bundle.outputFiles[0].text, compatibilityDate: date, compatibilityFlags: flags };
    const platformOptions = platform.convertV4MiniflareOptions
      ? { ...platform.convertV4MiniflareOptions(legacyOptions), telemetry: { enabled: false } } : legacyOptions;
    const mf = new platform.Miniflare(platformOptions);
    try {
      for (let i = 0; i < 2; i++) {
        const response = await mf.dispatchFetch('http://localhost/verify'); const body = await response.text(); assert.equal(response.status, 200, body);
        const report = JSON.parse(body); assert.equal(report.scopeReleased, 2); assert.equal(report.checks.length, 2); console.log(`${label}: ${body}`);
      }
    } finally { await mf.dispose(); }
  }
  console.log('Installed package ran in stable workerd and current Wrangler workerd, without Node compatibility; no deployment.');
}
mkdirSync(join(root, 'artifacts'), { recursive: true });
writeFileSync(join(root, 'artifacts/effect-workers-package-latest.txt'), workspace + '\n');
