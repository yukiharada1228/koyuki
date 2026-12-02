import {mkdtempSync, mkdirSync, existsSync, copyFileSync, writeFileSync, readFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {run} from './shared/repository-command.mjs';

const root = resolve(import.meta.dirname, '..');
const verify = process.argv[2] === '--verify';
const requested = process.argv[2] === '--prepare' && process.argv[3];
if (!verify && !requested) throw Error('Use --verify or --prepare /unused/path');
if (requested && existsSync(resolve(requested))) throw Error('Refusing to overwrite an existing directory');
mkdirSync(join(root, 'artifacts'), {recursive:true});
const evidence = mkdtempSync(join(root, 'artifacts/quick-start-package-'));
const consumer = verify ? join(evidence, 'consumer') : resolve(requested);
try {
  run('npm', ['run', 'build']);
  const packed = JSON.parse(run('npm', ['pack', ...(process.env.KOYUKI_PACKAGE_SPEC ? [process.env.KOYUKI_PACKAGE_SPEC] : []), '--ignore-scripts', '--json', '--pack-destination', evidence]))[0];
  mkdirSync(consumer);
  copyFileSync(join(evidence, packed.filename), join(consumer, 'koyuki-development.tgz'));
  for (const name of ['react-server-domain.ts', 'react-server.tsx', 'react-server-check.ts'])
    copyFileSync(join(root, 'website/examples', name), join(consumer, name));
  writeFileSync(join(consumer, 'main.ts'), `import {submitForActor} from './react-server.js';
console.log(await submitForActor('employee-1', 1200));
console.log(await submitForActor('employee-1', -1));
`);
  writeFileSync(join(consumer, 'test.ts'), `import {verifyReactServerExample} from './react-server-check.js';
await verifyReactServerExample();
console.log('Quick Start: success, business failure, parallel actor isolation and invalid inputs checked.');
`);
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({private:true,type:'module',scripts:{check:'tsc --noEmit',build:'tsc',test:'tsx test.ts',start:'tsx main.ts'},dependencies:{koyuki:'file:./koyuki-development.tgz'},devDependencies:{typescript:'7.0.2',tsx:'4.23.15','@types/react':'^19.3.0'}},null,2)+'\n');
  writeFileSync(join(consumer, 'tsconfig.json'), JSON.stringify({compilerOptions:{target:'ES2022',module:'NodeNext',moduleResolution:'NodeNext',strict:true,types:[],jsx:'react-jsx',declaration:true,outDir:'compiled'},include:['*.ts','*.tsx']},null,2)+'\n');
  if (verify) {
    run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund'], consumer);
    for (const version of ['7.0.2', '6.0.3']) {
      if (version.startsWith('6')) run('npm', ['install', '--save-dev', 'typescript@'+version, '--ignore-scripts', '--no-audit', '--no-fund'], consumer);
      process.stdout.write(run('npm', ['run', 'check'], consumer));
      process.stdout.write(run('npm', ['run', 'build'], consumer));
      writeFileSync(join(consumer, 'declaration-client.ts'), `import {submitForActor, submission} from './compiled/react-server.js';
import {createServerRoot} from 'koyuki/react-server';
export async function check() {
 const root=createServerRoot();
 if(false) {
  // @ts-expect-error emitted declarations retain numeric operation input
  root.execute(submission,{amount:'1200'});
 }
 const result=await submitForActor('employee-1',1200);
 if(result.ok) {const amount:number=result.value.amount; return amount;}
 const error:'InvalidAmount'=result.error; return error;
}
`);
      process.stdout.write(run('npm', ['run', 'check'], consumer));
      for (const mode of ['development', 'production']) {
        const env = {...process.env, NODE_ENV:mode};
        process.stdout.write(run(process.execPath, ['compiled/test.js'], consumer, env));
        process.stdout.write(run('npm', ['start'], consumer, env));
      }
      // Do not include a previous compiler's declaration consumer in the next emission.
      writeFileSync(join(consumer, 'declaration-client.ts'), 'export {};\n');
      console.log('Quick Start public package, TypeScript '+version+' and generated declaration client passed.');
    }
    const sources = ['react-server-domain.ts', 'react-server.tsx', 'react-server-check.ts'];
    if (!sources.every(name => readFileSync(join(consumer,name)).equals(readFileSync(join(root,'website/examples',name)))))
      throw Error('Quick Start sources drifted from the published lesson');
  }
  console.log(`Prepared ${consumer}. Run npm install, npm run check, npm test and npm start there.`);
} finally {
  console.log('Preserved Quick Start package evidence:', evidence);
}
