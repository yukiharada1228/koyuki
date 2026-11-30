import { mkdtempSync, copyFileSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { run } from './shared/repository-command.mjs';
const root = resolve(import.meta.dirname, '..');
const temp = mkdtempSync(join(tmpdir(), 'koyuki-react-server-'));
let passed = false;
try {
  const packed = JSON.parse(run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', temp], root))[0];
  const archive = join(temp, packed.filename);
  writeFileSync(join(temp, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies: { koyuki: `file:${archive}` }, devDependencies: { '@types/react': '^19.3.0' } }));
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund'], temp);
  copyFileSync(join(root, 'scripts/fixtures/package/react-server-consumer.ts'), join(temp, 'consumer.ts'));
  writeFileSync(join(temp, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target:'ES2022', module:'NodeNext', moduleResolution:'NodeNext', strict:true, types:[], outDir:'out' }, files:['consumer.ts'] }));
  run(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', join(temp, 'tsconfig.json')], temp);
  for (const mode of ['development', 'production']) {
    process.stdout.write(`${mode}: ${run(process.execPath, ['out/consumer.js'], temp, { ...process.env, NODE_ENV: mode })}`);
  }
  const manifest = JSON.parse(readFileSync(join(temp,'node_modules/koyuki/package.json')));
  if (!manifest.peerDependencies.react || manifest.dependencies['react-reconciler'] !== '0.34.0') throw Error('Missing React dependency contracts');
  passed = true;
} finally {
  if (passed) rmSync(temp, { recursive: true, force: true });
  else console.error('Preserved failing React server consumer:', temp);
}
