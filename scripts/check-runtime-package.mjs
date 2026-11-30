import { mkdtempSync, copyFileSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { run } from './shared/repository-command.mjs';
const root = resolve(import.meta.dirname, '..');
const temp = mkdtempSync(join(tmpdir(), 'koyuki-current-package-'));
let passed = false;
try {
  const packed = JSON.parse(run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', temp], root))[0];
  writeFileSync(join(temp, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies: { koyuki: `file:./${packed.filename}` }, devDependencies: { '@types/react': '^19.3.0' } }));
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund'], temp);
  for (const file of ['reject-react.mjs','headless-consumer.mjs'])
    copyFileSync(join(root,'scripts/fixtures/package',file),join(temp,file));
  run(process.execPath, ['--import','./reject-react.mjs','headless-consumer.mjs'], temp);
  const manifest = JSON.parse(readFileSync(join(temp, 'node_modules/koyuki/package.json')));
  if (Object.keys(manifest.exports).sort().join() !== ['.','./core','./react-server','./testing'].join()) throw Error('Unexpected package entry');
  const files = readdirSync(join(temp, 'node_modules/koyuki/dist'));
  for (const name of ['authoring','composition','wiring','application','program','jsx-runtime','jsx-dev-runtime','authoring-view','compile-operation','operation-runtime']) {
    if (files.some(file => file === name + '.js' || file === name + '.d.ts')) throw Error(`Removed module shipped: ${name}`);
  }
  copyFileSync(join(root, 'scripts/fixtures/package/runtime-consumer.ts'), join(temp, 'consumer.ts'));
  writeFileSync(join(temp, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target:'ES2022',module:'NodeNext',moduleResolution:'NodeNext',strict:true,types:[],outDir:'out' },files:['consumer.ts'] }));
  process.stdout.write(run(process.execPath, [join(root,'node_modules/typescript/bin/tsc'),'-p',join(temp,'tsconfig.json')], temp));
  for (const mode of ['development', 'production'])
    process.stdout.write(mode + ': ' + run(process.execPath, ['out/consumer.js'], temp, { ...process.env, NODE_ENV: mode }));
  passed = true;
} finally {
  if (passed) rmSync(temp, { recursive: true, force: true });
  else console.error('Preserved failing package consumer:', temp);
}
