import { classifyInlineInference } from './inline-inference-observation.mjs';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, realpathSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, resolve, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8' });
  if (result.error || result.status !== 0) throw new Error(result.stdout + result.stderr || String(result.error));
  return result.stdout;
}
const registry = process.argv.includes('--registry');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const packed = registry ? null : JSON.parse(run('npm', ['pack', '--ignore-scripts', '--json']))[0];
const dependency = registry ? version : `file:${join(root, packed.filename)}`;
const temp = mkdtempSync(join(tmpdir(), 'koyuki-runtime-contract-'));
try {
  writeFileSync(join(temp, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies: { koyuki: dependency } }));
  run('npm', ['install', '--prefer-online', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], temp);
  const installed = join(temp, 'node_modules/koyuki');
  const manifest = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'));
  const expectedDependencies = registry ? (manifest.dependencies ?? {}) : { '@standard-schema/spec': '1.1.0', effect: '4.1.7' };
  assert.deepEqual(manifest.dependencies ?? {}, expectedDependencies);
  for (const key of ['optionalDependencies', 'peerDependencies']) assert.equal(Object.keys(manifest[key] ?? {}).length, 0, `${key} must be empty`);
  for (const key of ['bundledDependencies', 'bundleDependencies']) assert(manifest[key] === undefined || manifest[key] === false || (Array.isArray(manifest[key]) && manifest[key].length === 0), `${key} must be empty`);
  for (const hook of ['preinstall', 'install', 'postinstall']) assert.equal(manifest.scripts?.[hook], undefined, `${hook} must not require development tools`);
  const tree = JSON.parse(run('npm', ['ls', '--all', '--omit=dev', '--json'], temp));
  assert.deepEqual(Object.keys(tree.dependencies), ['koyuki']);
  assert.deepEqual(Object.keys(tree.dependencies.koyuki.dependencies ?? {}), Object.keys(expectedDependencies));
  const dist = join(installed, 'dist');
  const files = readdirSync(dist).filter(name => name.endsWith('.js'));
  const bundled = await build({ entryPoints: files.map(name => join(dist, name)), outdir: join(temp, 'bundle'), bundle: true, platform: 'browser', packages: 'external', format: 'esm', write: false, metafile: true });
  for (const output of Object.values(bundled.metafile.outputs)) for (const entry of output.imports) assert(!entry.external || entry.path.startsWith('effect/'), `Unexpected external runtime import: ${entry.path}`);
  for (const input of Object.keys(bundled.metafile.inputs)) assert(!relative(realpathSync(dist), realpathSync(resolve(input))).startsWith('..'), 'runtime import escapes package');
  writeFileSync(join(temp, 'consumer.ts'), `import { business, workflow, defineUseCase, step, ok, fromThrowable, fromPromise, process as effectProcess, collectEach, foldEach, collectEffects, err, type Result } from 'koyuki';
const ordinary = business({ name: 'observed', load: async (n: number) => ok(n), save: async (n: number) => ok(n), operations: { go: [(n: number) => ok(n + 1)] } });
const businessReport = await ordinary.go.runDetailed(1, { input: value => String(value), result: value => value.ok });
const selected: string = businessReport.observations[0]!.input;
const selectedResult: boolean = businessReport.observations[0]!.result;
const parse = fromThrowable((text: string) => JSON.parse(text) as unknown, () => 'InvalidJson' as const);
const read = fromPromise(async (id: string) => id.length, () => 'Unavailable' as const);
const rows: Result<readonly string[], readonly { readonly index: number; readonly error: 'Invalid' }[]> =
  collectEach((n: number): Result<string, 'Invalid'> => n > 0 ? ok(String(n)) : err('Invalid'))([1, -1]);
const observed = workflow('increment', (n: number) => ok(n + 1)).inspect(2, { input: value => String(value), result: value => value.ok });
const capturedInput: string = observed.observations[0]!.input;
const capturedResult: boolean = observed.observations[0]!.result;
const sent: Result<readonly string[], readonly { readonly index: number; readonly error: 'Offline' }[]> = await collectEffects(async (n: number): Promise<Result<string, 'Offline'>> => ok(String(n)), { concurrency: 2 })([1, 2]);
const total: Result<number, 'Invalid'> = foldEach(() => 0, (state, item: number): Result<number, 'Invalid'> => item < 0 ? err('Invalid') : ok(state + item))([1, 2]);
const delivery: Result<string, never> = await effectProcess<number>().effect('send', async n => ok(String(n))).run(2);
const parsed: Result<unknown, 'InvalidJson'> = parse('{}');
const fetched: Result<number, 'Unavailable'> = await read('a');
const operation = defineUseCase({ operation: 'web', load: async (input: number) => ok(input),
  transition: { validate: step('validate', (n: number) => ok(n)), require: [] as const, evolve: step('double', (n: number) => ok(n * 2)) },
  save: async (value: number) => ok(value),
});
const result = await operation.run(2);
if (result.ok) { const n: number = result.value; console.log(n); }
`);
  if (!registry) writeFileSync(join(temp, 'connection-types.ts'), readFileSync(join(root, 'src/command-connection-types.test.ts'), 'utf8').replaceAll("'./framework/index.js'", "'koyuki'"));
  if (!registry) writeFileSync(join(temp, 'branch-narrowing-types.ts'), readFileSync(join(root, 'scripts/fixtures/branch-narrowing-types.ts'), 'utf8'));
  if (!registry) writeFileSync(join(temp, 'typed-branch-guide.ts'), readFileSync(join(root, 'docs/typed-branch.md'), 'utf8').split('```ts\n')[1].split('```')[0]);
  if (!registry) writeFileSync(join(temp, 'combine-types.ts'), readFileSync(join(root, 'scripts/fixtures/combine-types.ts'), 'utf8'));
  if (!registry) writeFileSync(join(temp, 'combine-guide.ts'), readFileSync(join(root, 'docs/combine.md'), 'utf8').split('```ts\n')[1].split('```')[0]);
  if (!registry) writeFileSync(join(temp, 'with-input-alternatives-guide.ts'), readFileSync(join(root, 'docs/with-input-alternatives.md'), 'utf8').split('```ts\n')[1].split('```')[0]);
  if (!registry) writeFileSync(join(temp, 'business-operation-table-guide.ts'), readFileSync(join(root, 'docs/business-operation-table.md'), 'utf8').split('```ts\n')[1].split('```')[0]);
  if (!registry) writeFileSync(join(temp, 'business-diagnostics-guide.ts'), readFileSync(join(root, 'docs/business-diagnostics.md'), 'utf8').split('```ts\n')[1].split('```')[0]);
  if (!registry) writeFileSync(join(temp, 'effect-projection-guide.ts'), readFileSync(join(root, 'docs/effect-projection.md'), 'utf8').split('```ts\n')[1].split('```')[0]);
  if (!registry) writeFileSync(join(temp, 'retry-guide.ts'), readFileSync(join(root, 'docs/retry.md'), 'utf8').split('```ts\n')[1].split('```')[0]);
  if (!registry) writeFileSync(join(temp, 'finite-model-guide.ts'), readFileSync(join(root, 'docs/finite-model.md'), 'utf8').split('```ts\n')[1].split('```')[0]);
  if (!registry) writeFileSync(join(temp, 'model-sequences-guide.ts'), readFileSync(join(root, 'docs/model-sequences.md'), 'utf8').split('```ts\n')[1].split('```')[0]);
  if (!registry) writeFileSync(join(temp, 'async-model-sequences-guide.ts'), readFileSync(join(root, 'docs/async-model-sequences.md'), 'utf8').split('```ts\n')[1].split('```')[0]);
  if (!registry) writeFileSync(join(temp, 'event-payload-shrinking-guide.ts'), readFileSync(join(root, 'docs/event-payload-shrinking.md'), 'utf8').split('```ts\n')[1].split('```')[0]);
  if (!registry) writeFileSync(join(temp, 'initial-state-shrinking-guide.ts'), readFileSync(join(root, 'docs/initial-state-shrinking.md'), 'utf8').split('```ts\n')[1].split('```')[0]);
  if (!registry) writeFileSync(join(temp, 'business-local-load-guide.ts'), readFileSync(join(root, 'docs/business-local-load.md'), 'utf8').split('```ts\n')[1].split('```')[0]);
  if (!registry) writeFileSync(join(temp, 'transition-inference-limit.ts'), readFileSync(join(root, 'scripts/fixtures/transition-inference-limit.ts'), 'utf8'));
  writeFileSync(join(temp, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, noEmit: true, types: [], lib: ['ES2022', 'DOM'] }, include: ['consumer.ts', ...(!registry ? ['with-input-alternatives-guide.ts', 'connection-types.ts', 'branch-narrowing-types.ts', 'typed-branch-guide.ts', 'combine-types.ts', 'combine-guide.ts', 'finite-model-guide.ts', 'model-sequences-guide.ts', 'async-model-sequences-guide.ts', 'event-payload-shrinking-guide.ts', 'initial-state-shrinking-guide.ts', 'business-local-load-guide.ts', 'retry-guide.ts', 'effect-projection-guide.ts', 'business-diagnostics-guide.ts', 'business-operation-table-guide.ts'] : []), 'node_modules/koyuki/dist/**/*.d.ts'] }));
  run(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '--project', join(temp, 'tsconfig.json')], temp);
  if (!registry) {
    const probePath = join(temp, 'transition-inference-limit.ts');
    const probe = readFileSync(probePath, 'utf8');
    const options = JSON.parse(readFileSync(join(temp, 'tsconfig.json'), 'utf8')).compilerOptions;
    const config = join(temp, 'inline-inference-config.json');
    writeFileSync(config, JSON.stringify({ compilerOptions: options, files: ['transition-inference-limit.ts'] }));
    const compileProbe = source => {
      writeFileSync(probePath, source);
      return classifyInlineInference(source, spawnSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '--project', config, '--pretty', 'false'], { cwd: temp, encoding: 'utf8' }));
    };
    const observation = compileProbe(probe);
    // A fully typed ordinary lambda supplies a real accepted control today.
    // It is not evidence that the original higher-order inline call is fixed.
    const direct = probe.replace('withInput(quote)', "((amount: number): Result<Readonly<{ input: number; value: number }>, 'Declined'> => ok({ input: amount, value: amount * 2 }))");
    if (direct === probe || compileProbe(direct).status !== 'supported') throw Error('Inline inference accepted control failed');
    for (const broken of [
      probe.replace('const exact: Equal<ReturnType<typeof valid.run>, Result<number,', 'const exact: Equal<ReturnType<typeof valid.run>, Result<string,'),
      direct.replace('const exactInlineResult: Equal<ReturnType<typeof inline.run>, Result<number,', 'const exactInlineResult: Equal<ReturnType<typeof inline.run>, Result<string,'),
      direct.replace('value: number }>', 'value: any }>'),
    ]) {
      if (broken === probe || broken === direct) throw Error('Inline inference precision control did not apply');
      let rejected = false;
      try { compileProbe(broken); } catch { rejected = true; }
      if (!rejected) throw Error('Inline inference observer accepted an unrelated or erased-type failure');
    }
    writeFileSync(probePath, probe);
    console.log(`Inline requirement inference: ${observation.status}; accepted improvement control and three precision/refusal controls verified. No compiler patch used.`);
  }
  console.log(`Verified ${manifest.name}@${manifest.version}: only Effect runtime imports (schema spec is type-only), ${files.length} local-only JS modules and all public declarations, consumer types without @types/node.`);
} finally { rmSync(temp, { recursive: true, force: true }); }
