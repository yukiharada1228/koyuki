import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { run } from './shared/repository-command.mjs';
const root = resolve(import.meta.dirname, '..');
const verify = process.argv[2] === '--verify';
const requested = process.argv[2] === '--prepare' && process.argv[3];
if (!verify && !requested) throw Error('Use --verify or --prepare /unused/path');
const temp = mkdtempSync(join(tmpdir(), 'koyuki-react-bookings-consumer-'));
let passed = false;
try {
  const consumer = verify ? join(temp, 'consumer') : resolve(requested);
  if (existsSync(consumer)) throw Error('Refusing to overwrite an existing directory');
  run('npm', ['run', 'build']);
  const packed = JSON.parse(run('npm', ['pack', ...(process.env.KOYUKI_PACKAGE_SPEC ? [process.env.KOYUKI_PACKAGE_SPEC] : []), '--ignore-scripts', '--json', '--pack-destination', temp]))[0];
  mkdirSync(consumer);
  cpSync(join(root, 'examples/react-server-bookings'), consumer, { recursive: true, filter: path => !/(?:node_modules|package-lock\.json|\.tgz)(?:\/|$)/.test(path) });
  cpSync(join(temp, packed.filename), join(consumer, 'koyuki-development.tgz'));
  const manifestPath = join(consumer, 'package.json');
  const manifest = JSON.parse(readFileSync(manifestPath));
  manifest.dependencies.koyuki = 'file:./koyuki-development.tgz';
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  if (verify) {
    run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund'], consumer);
    process.stdout.write(run('npm', ['run', 'check'], consumer));
    writeFileSync(join(consumer, 'tsconfig.emit.json'), JSON.stringify({ extends: './tsconfig.json', compilerOptions: { noEmit: false, declaration: true, outDir: 'compiled' }, exclude: ['declaration-client.tsx', 'compiled'] }));
    const emit = () => run(process.execPath, [join(consumer, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.emit.json'], consumer);
    emit();
    writeFileSync(join(consumer, 'declaration-client.tsx'), `import {createServerRoot} from 'koyuki/react-server';
import {BookingService, startBookingService, cancellation, type CancellationReport} from './compiled/app.js';
import type {BookingServiceRepository} from './compiled/ports.js';
import type {ActorId, CancelInput} from './compiled/model.js';
export function connect(root:ReturnType<typeof createServerRoot>, repository:BookingServiceRepository, input:CancelInput, actor:ActorId):Promise<CancellationReport> {
 if(false) {
  // @ts-expect-error emitted declarations retain the BookingId/ActorId distinction
  root.execute(cancellation,{...input,id:actor});
  // @ts-expect-error component props cannot accept a booking ID as actor
  <BookingService repository={repository} actor={input.id} notify={async()=>{}} />;
  // @ts-expect-error startup does not provide an untyped bypass
  startBookingService(repository,input.id,async()=>{});
 }
 return root.execute(cancellation,input);
}`);
    process.stdout.write(run('npm', ['run', 'check'], consumer));
    process.stdout.write(run(process.execPath, ['compiled/main.js'], consumer));
    process.stdout.write(run(process.execPath, ['compiled/main.js'], consumer, { ...process.env, NODE_ENV: 'production' }));
    process.stdout.write(run('npm', ['test'], consumer));
    process.stdout.write(run('npm', ['start'], consumer));
    process.stdout.write(run('npm', ['test'], consumer, { ...process.env, NODE_ENV: 'production' }));
    run('npm', ['install', '--save-dev', 'typescript@6.0.3', '--ignore-scripts', '--no-audit', '--no-fund'], consumer);
    emit();
    process.stdout.write(run('npm', ['run', 'check'], consumer));
    process.stdout.write(run(process.execPath, ['compiled/main.js'], consumer));
    process.stdout.write(run(process.execPath, ['compiled/main.js'], consumer, { ...process.env, NODE_ENV: 'production' }));
    console.log('Booking component props checked with TypeScript 7.0.2 and 6.0.3.');
    console.log('Booking model declarations, declaration clients and emitted JavaScript passed for both compilers.');
    console.log('Independent React/SQLite booking consumer passed in development and production.');
  } else console.log(`Prepared ${consumer}. Run npm install, npm run check, npm test and npm start there.`);
  passed = true;
} finally {
  if (passed) rmSync(temp, { recursive: true, force: true });
  else console.error('Preserved failing booking consumer:', temp);
}
