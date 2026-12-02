import { mkdtempSync, copyFileSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { run } from './shared/repository-command.mjs';
const root = resolve(import.meta.dirname, '..');
const temp = mkdtempSync(join(tmpdir(), 'koyuki-react-server-'));
let passed = false;
try {
  const packed = JSON.parse(run('npm', ['pack', ...(process.env.KOYUKI_PACKAGE_SPEC ? [process.env.KOYUKI_PACKAGE_SPEC] : []), '--ignore-scripts', '--json', '--pack-destination', temp], root))[0];
  const archive = join(temp, packed.filename);
  writeFileSync(join(temp, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies: { koyuki: `file:${archive}` }, devDependencies: { '@types/react': '19.3.0', typescript: '7.0.2', ts6: 'npm:typescript@6.0.3' } }));
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund'], temp);
  copyFileSync(join(root, 'scripts/fixtures/package/react-server-consumer.ts'), join(temp, 'consumer.ts'));
  for (const reactVersion of ['19.3.0', '19.3.1']) {
    run('npm', ['install','--no-save','--ignore-scripts','--no-audit','--no-fund','react@'+reactVersion],temp);
    const installedReact = JSON.parse(readFileSync(join(temp,'node_modules/react/package.json'))).version;
    if (installedReact !== reactVersion) throw Error('React version matrix mismatch');
  for (const [version, compiler] of [['6', 'ts6'], ['7', 'typescript']]) {
    const outDir = 'out-' + version;
    const config = { compilerOptions: { target:'ES2022', module:'NodeNext', moduleResolution:'NodeNext', strict:true, types:[], declaration:true, outDir }, files:['consumer.ts'] };
    writeFileSync(join(temp, 'tsconfig.json'), JSON.stringify(config));
    run(process.execPath, [join(temp, 'node_modules', compiler, 'bin/tsc'), '-p', join(temp, 'tsconfig.json')], temp);
    writeFileSync(join(temp,'client.ts'), `import {numericAlias} from './${outDir}/consumer.js';
import {createServerRoot,type ServerOperationDefinition} from 'koyuki/react-server';
const root=createServerRoot();
const result:Promise<number>=root.execute(numericAlias,1);
// @ts-expect-error declaration clients retain the operation input
root.execute(numericAlias,'wrong');
// @ts-expect-error declaration clients cannot widen operation inputs
const bad:ServerOperationDefinition<unknown,Promise<number>>=numericAlias;
void result;void bad;
`);
    writeFileSync(join(temp,'client.json'),JSON.stringify({compilerOptions:{...config.compilerOptions,noEmit:true},files:['client.ts']}));
    run(process.execPath,[join(temp,'node_modules',compiler,'bin/tsc'),'-p',join(temp,'client.json')],temp);
    for (const mode of ['development', 'production']) {
      process.stdout.write(`React ${reactVersion} TypeScript ${version} ${mode}: ${run(process.execPath, [outDir+'/consumer.js'], temp, { ...process.env, NODE_ENV: mode })}`);
    }
  }
  }
  const manifest = JSON.parse(readFileSync(join(temp,'node_modules/koyuki/package.json')));
  if (!manifest.peerDependencies.react || manifest.dependencies['react-reconciler'] !== '0.34.0') throw Error('Missing React dependency contracts');
  passed = true;
} finally {
  if (passed) rmSync(temp, { recursive: true, force: true });
  else console.error('Preserved failing React server consumer:', temp);
}
