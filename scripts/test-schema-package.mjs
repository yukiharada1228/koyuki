import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
function run(args, cwd = root) {
  const result = spawnSync('npm', args, { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.stdout;
}
const temp = mkdtempSync(join(tmpdir(), 'koyuki-schema-'));
try {
  run(['run', 'build']);
  const pack = JSON.parse(run(['pack', '--ignore-scripts', '--json', '--pack-destination', temp]))[0];
  writeFileSync(join(temp, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies: { koyuki: `file:./${pack.filename}`, valibot: '1.5.0' }, devDependencies: { typescript: '7.0.2', tsx: '4.23.15' } }));
  for (const file of ['booking.tsx', 'verify.ts']) copyFileSync(join(root, 'examples/schema-boundaries', file), join(temp, file));
  writeFileSync(join(temp, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, noEmit: true, types: [], lib: ['ES2022', 'DOM'], jsx: 'react', jsxFactory: 'h' }, include: ['*.ts', '*.tsx'] }));
  run(['install', '--ignore-scripts', '--no-audit', '--no-fund'], temp);
  for (const version of ['7.0.2', '6.0.3']) {
    if (version === '6.0.3') run(['install', '--save-dev', `typescript@${version}`, '--ignore-scripts', '--no-audit', '--no-fund'], temp);
    rmSync(join(temp, 'client.ts'), { force: true });
    run(['exec', '--', 'tsc', '--noEmit'], temp);
    run(['exec', '--', 'tsc', '--noEmit', 'false', '--declaration', '--emitDeclarationOnly', '--outDir', 'declarations'], temp);
    writeFileSync(join(temp, 'client.ts'), `import { parseInput, parseActor } from './declarations/booking.js';
async function check() {
const input = await parseInput({ id: 'one' }), actor = await parseActor('alice');
if(input.ok && actor.ok) {
// @ts-expect-error Serialized declarations must preserve distinct ID brands.
const wrong: typeof input.value.id = actor.value;
void wrong;
}}
void check;`);
    run(['exec', '--', 'tsc', '--noEmit'], temp);
    console.log(`Schema public imports and declaration consumer: TypeScript ${version} passed.`);
  }
  console.log(run(['exec', '--', 'tsx', 'verify.ts'], temp).trim());
  const emitted = readFileSync(join(temp, 'node_modules/koyuki/dist/schema.js'), 'utf8');
  assert(!emitted.includes('@standard-schema/spec'), 'Spec must remain a type-only import');
} finally { rmSync(temp, { recursive: true, force: true }); }
