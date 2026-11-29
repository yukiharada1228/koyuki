import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
const root = resolve(import.meta.dirname, '..');
const workspace = mkdtempSync(join(tmpdir(), 'koyuki-expense-withdrawal-'));
console.log('Withdrawal consumer:', workspace);
function run(command, args, cwd = workspace) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 12 * 1024 * 1024, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  assert.equal(result.status, 0, `${command} ${args.join(' ')}\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}
// Stage the real sample once and apply only the feature delta. No SDK source or tarball.
cpSync(join(root, 'examples/expenses-workers'), workspace, { recursive: true, filter: p => !p.split('/').some(part => ['node_modules', '.wrangler'].includes(part)) });
const patch = join(root, 'scripts/fixtures/expense-withdrawal/change.patch');
run('git', ['apply', '--check', patch]); run('git', ['apply', patch]);
for (const file of ['probe.tsx', 'pure-types.ts', 'shared-application.tsx']) cpSync(join(root, 'scripts/fixtures/expense-withdrawal', file), join(workspace, file));
cpSync(join(root, 'website/examples/quickstart.tsx'), join(workspace, 'docs-quickstart.tsx'));
cpSync(join(root, 'website/examples/expense-lesson.tsx'), join(workspace, 'docs-expense-lesson.tsx'));
writeFileSync(join(workspace,'docs-quickstart-run.ts'), `import {demo} from './docs-quickstart.js';import{verifyLesson}from'./docs-expense-lesson.js';await verifyLesson();const result=await demo();if(!result.ok||result.value.kind!=='submitted')throw Error('PublishedQuickStartFailed');console.log('Published alpha.8 documentation Quick Start passed');\n`);
cpSync(join(root, 'scripts/fixtures/expenses-workers-faults.ts'), join(workspace, 'faults.ts'));
const manifest = JSON.parse(readFileSync(join(workspace, 'package.json')));
assert.equal(manifest.dependencies.koyuki, '0.1.0-alpha.8');
run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund']);
assert.equal(JSON.parse(readFileSync(join(workspace, 'node_modules/koyuki/package.json'))).version, '0.1.0-alpha.8');
const config = JSON.parse(readFileSync(join(workspace, 'wrangler.jsonc')));
config.d1_databases.push({ binding: 'WEST', database_name: 'west', database_id: '00000000-0000-0000-0000-000000000003' });
writeFileSync(join(workspace, 'wrangler.jsonc'), JSON.stringify(config));
run('npx', ['wrangler', 'types']);
run('npx', ['wrangler', 'types', '--config', 'notifications/wrangler.jsonc', 'notifications/worker-configuration.d.ts', '--env-interface', 'NotificationEnv', '--include-main-module=false']);
for (const version of ['7.0.2', '6.0.3']) {
  if (version === '6.0.3') run('npm', ['install', '--save-dev', `typescript@${version}`, '--ignore-scripts', '--no-audit', '--no-fund']);
  run('npx', ['tsc']); run('npx', ['tsc', '-p', 'notifications/tsconfig.json']);
  const files = run('npx', ['tsc', '--listFilesOnly']) + run('npx', ['tsc', '-p', 'notifications/tsconfig.json', '--listFilesOnly']);
  assert(!files.includes('lib.dom.d.ts') && !files.includes('@types/node/') && !files.includes('/effect/dist/'));
  run('npx', ['tsc', '--noEmit', 'false', '--declaration', '--emitDeclarationOnly', '--outDir', `declarations-${version}`]);
  writeFileSync(join(workspace, 'declaration-client.ts'), `import {infer} from './declarations-${version}/pure-types.js';import type {ExpenseRepository} from './application.js';export const call=(repository:ExpenseRepository)=>infer(repository);\n`);
  run('npx', ['tsc']); console.log('Withdrawal public types/declarations TS', version, 'passed');
  console.log(run('npx', ['tsx', 'pure-types.ts']));
  console.log(run('npx', ['tsx', 'docs-quickstart-run.ts']));
}
async function bundle(entry) {
  const result = await build({ entryPoints: [join(workspace, entry)], bundle: true, platform: 'browser', format: 'esm', write: false, metafile: true });
  assert.equal(Object.values(result.metafile.outputs).flatMap(o => o.imports).length, 0);
  assert(!Object.keys(result.metafile.inputs).some(p => p.includes('/src/framework/')));
  return result.outputFiles[0].text;
}
const production = await bundle('worker.ts');
assert(!production.includes('/__test/'));
const probe = await bundle('probe.tsx'), receiver = await bundle('notifications/worker.ts');
const require = createRequire(join(workspace, 'node_modules/wrangler/package.json'));
const platform = require('miniflare');
const consumer = createRequire(join(workspace, 'package.json'));
const jwt = await import(consumer.resolve('hono/jwt'));
const secret = crypto.randomUUID() + crypto.randomUUID();
const tokens = Object.fromEntries(await Promise.all(['employee', 'manager', 'finance', 'outsider'].map(async sub => [sub, await jwt.sign({ sub, iss: 'expense-auth', aud: 'expenses', exp: Math.floor(Date.now()/1000)+3600 }, secret, 'HS256')])));
let mf, db, inbox, west, failNotification = false, loseAck = false;
const attempts = [];
async function start() {
  if (mf) await mf.dispose();
  const common = { modules: true, compatibilityDate: '2026-11-28', compatibilityFlags: ['no_nodejs_compat', 'no_nodejs_compat_v2'] };
  const options = { resourcePersistencePath: join(workspace, 'isolated-state'), workers: [
    { ...common, name: 'expenses', script: probe, d1Databases: { DB: 'withdraw-east', WEST: 'withdraw-west' }, bindings: { AUTH_SECRET: secret, JWT_ISSUER: 'expense-auth', JWT_AUDIENCE: 'expenses' }, serviceBindings: { NOTIFICATIONS: async request => {
      attempts.push(await request.clone().json());
      if (failNotification) return new Response(null, { status: 503 });
      const response = await (await mf.getWorker('notifications')).fetch(request);
      if (loseAck && response.ok) { loseAck = false; await response.body?.cancel(); return new Response(null, { status: 503 }); }
      return response;
    } } },
    { ...common, name: 'notifications', script: receiver, d1Databases: { INBOX: 'withdraw-inbox' } },
  ] };
  mf = new platform.Miniflare(platform.convertV4MiniflareOptions ? { ...platform.convertV4MiniflareOptions(options), telemetry: { enabled: false } } : options);
  db = await mf.getD1Database('DB', 'expenses'); west = await mf.getD1Database('WEST', 'expenses'); inbox = await mf.getD1Database('INBOX', 'notifications');
}
async function snapshot(database, table) { return (await database.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()).results; }
async function counts() { return [(await snapshot(db, 'receipts')).length, (await snapshot(db, 'outbox')).length, (await snapshot(inbox, 'notifications')).length, attempts.length]; }
async function row(id, database = db) { return JSON.parse((await database.prepare('SELECT value FROM expenses WHERE id=?').bind(id).first()).value); }
async function seed(id, kind = 'submitted', database = db, owner = 'employee') {
  const state = kind === 'submitted' ? { route: { kind: 'manager-and-finance', financeApprover: 'finance' } }
    : kind === 'manager-approved' ? { managerApprovedBy: 'manager', financeApprover: 'finance' }
    : kind === 'approved' ? { approvedBy: 'finance', approval: { kind: 'manager-and-finance', managerApprovedBy: 'manager' } }
    : kind === 'returned' ? { returnedBy: 'manager', reason: 'fix' } : {};
  const value = { id, kind, owner, manager: 'manager', amount: 100000, purpose: 'Travel', version: 1, ...state };
  await database.prepare('INSERT INTO expenses VALUES(?,?,?)').bind(id, 1, JSON.stringify(value)).run(); return value;
}
async function post(id, action, requestId, expectedVersion = 1, actor = 'employee', reason = '', status = 200) {
  const response = await (await mf.getWorker('expenses')).fetch(`https://expenses/expenses/${id}/${action}`, { method: 'POST', headers: { Authorization: `Bearer ${tokens[actor]}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId, expectedVersion, reason }) });
  const body = await response.json(); if (status !== null) assert.equal(response.status, status, JSON.stringify(body)); else assert([200,409].includes(response.status), JSON.stringify(body)); return body;
}
async function scheduled() { assert.equal((await (await mf.getWorker('expenses')).scheduled({ cron: '*/5 * * * *' })).outcome, 'ok'); }
const checks = [];
try {
  await start();
  const sql = file => readFileSync(join(workspace, file), 'utf8').replace(/--[^\n]*/g, '').replace(/\s+/g, ' ');
  await db.exec(sql('migrations/0001_expenses.sql')); await west.exec(sql('migrations/0001_expenses.sql')); await inbox.exec(sql('notifications/migrations/0001_inbox.sql'));
  const invalidResponse=await(await mf.getWorker('expenses')).fetch('https://expenses/expenses/normal/withdraw',{method:'POST',headers:{Authorization:`Bearer ${tokens.employee}`,'Content-Type':'application/json'},body:JSON.stringify({requestId:'invalid',expectedVersion:1,actor:'manager'})});
  assert.equal(invalidResponse.status,400);assert.deepEqual(await counts(),[0,0,0,0]);
  const unauthenticated=await(await mf.getWorker('expenses')).fetch('https://expenses/expenses/normal/withdraw',{method:'POST'});
  assert.equal(unauthenticated.status,401);assert.deepEqual(await counts(),[0,0,0,0]);
  const before = await seed('normal');
  const committed = await post('normal', 'withdraw', 'withdraw', 1, 'employee', ' changed plans ');
  assert.equal(committed.kind, 'committed'); assert.equal(committed.value.kind, 'withdrawn'); assert.equal(committed.value.version, 2);
  assert.deepEqual(committed.value.previous, before); assert.equal(committed.value.withdrawalReason, 'changed plans');
  const savedCounts = await counts(); assert.deepEqual(savedCounts.slice(0,3), [1,1,1]);
  const replay = await post('normal', 'withdraw', 'withdraw', 1, 'employee', ' changed plans ');
  assert.equal(replay.kind, 'replayed'); assert.deepEqual(replay.value, committed.value); assert.deepEqual(await counts(), savedCounts);
  await post('normal', 'withdraw', 'withdraw', 1, 'employee', 'different', 409);
  await post('normal', 'approve', 'withdraw', 1, 'employee', ' changed plans ', 409);
  for (const [action, actor] of [['approve','manager'],['finance-approve','finance'],['return','manager'],['withdraw','employee'],['submit','employee']]) await post('normal', action, `terminal-${action}`, 2, actor, 'fix', 409);
  assert.deepEqual(await counts(), savedCounts);
  for (const kind of ['draft','returned','approved']) {
    await seed(kind, kind); const countsBefore = await counts();
    await post(kind, 'withdraw', `bad-${kind}`, 1, 'employee', '', 409); assert.deepEqual(await counts(), countsBefore);
  }
  await seed('forbidden');
  for (const actor of ['manager','finance','outsider']) { const c = await counts(); await post('forbidden','withdraw',`denied-${actor}`,1,actor,'',403); assert.deepEqual(await counts(),c); }
  checks.push('normal withdrawal, complete previous snapshot, monotonic version, exact replay, mismatched operation/input, forbidden/terminal states and no failed-rule saves/delivery');
  for (const [kind, action, actor] of [['submitted','approve','manager'],['manager-approved','finance-approve','finance']]) {
    for (let i=0;i<4;i++) {
      const id = `race-${kind}-${i}`; await seed(id, kind); const c = await counts();
      const response = await Promise.all([
        post(id,'withdraw',`${id}-withdraw`,1,'employee','', null),
        post(id,action,`${id}-approve`,1,actor,'', null),
      ]);
      assert.equal(response.filter(r=>r.kind==='committed').length,1); assert.equal(response.filter(r=>r.error==='Conflict').length,1);
      assert.equal((await row(id)).version,2); const after=await counts(); assert.equal(after[0],c[0]+1);assert.equal(after[1],c[1]+1);
    }
  }
  await seed('duplicate'); const c = await counts();
  const duplicates = await Promise.all(Array.from({length:6},()=>post('duplicate','withdraw','duplicate')));
  assert.equal(duplicates.filter(r=>r.kind==='committed').length,1);assert(duplicates.every(r=>r.kind==='committed'||r.kind==='replayed'));
  assert.equal((await row('duplicate')).version,2); assert.equal((await counts())[0],c[0]+1);assert.equal((await counts())[1],c[1]+1);
  checks.push('eight manager/finance approval races have exactly one CAS winner; six concurrent identical requests commit one receipt/update/outbox');
  await seed('rollback'); const rollbackBefore = await row('rollback'), rollbackCounts = await counts();
  await db.prepare("CREATE TRIGGER fail_receipt AFTER INSERT ON receipts WHEN NEW.request_id='rollback' BEGIN SELECT RAISE(ABORT,'injected_receipt_failure'); END").run();
  await post('rollback','withdraw','rollback',1,'employee','',503);
  assert.deepEqual(await row('rollback'),rollbackBefore);assert.deepEqual(await counts(),rollbackCounts);
  await db.prepare('DROP TRIGGER fail_receipt').run();
  checks.push('receipt failure rolls back expense and outbox, with no notification attempt');
  await seed('notification'); failNotification=true;const pending=await post('notification','withdraw','notification');
  assert.equal(pending.kind,'committed');assert.equal(pending.notification,'pending');assert.equal((await row('notification')).kind,'withdrawn');
  failNotification=false;loseAck=true;const receiverBefore=(await snapshot(inbox,'notifications')).length;
  await scheduled();const receiverAfter=(await snapshot(inbox,'notifications')).length;assert.equal(receiverAfter,receiverBefore+1);
  await scheduled();assert.equal((await snapshot(inbox,'notifications')).length,receiverAfter);
  const event=(await snapshot(db,'outbox')).find(e=>e.payload.includes('"id":"notification"'));
  const send=e=>(mf.getWorker('notifications').then(worker=>worker.fetch('https://notifications/events',{method:'POST',headers:{'Idempotency-Key':e.id,'Content-Type':'application/json'},body:JSON.stringify(e)})));
  const envelope={id:event.id,type:event.type,payload:JSON.parse(event.payload)};
  assert.equal((await send(envelope)).status,200);assert.equal((await send({...envelope,payload:{...envelope.payload,withdrawalReason:'different'}})).status,409);
  assert.equal((await send({...envelope,type:'expense.changed.v2'})).status,400);
  assert.equal((await snapshot(inbox,'notifications')).length,receiverAfter);
  checks.push('notification outage retains committed withdrawal; ACK-loss redelivery and same-ID content dedup preserve one receiver effect');
  for(const suffix of ['ack','unavailable']) {
    await seed(suffix);const response=await(await mf.getWorker('expenses')).fetch(`https://expenses/__test/${suffix}`,{method:'POST',body:JSON.stringify({id:suffix,requestId:suffix,expectedVersion:1})});
    assert.equal(response.status,suffix==='ack'?200:503);const result=await response.json();assert.equal(result.evidence.writes,1);assert.equal(result.evidence.commits,1);
    const c=await counts();await start();const recovered=await post(suffix,'withdraw',suffix);assert.equal(recovered.kind,'replayed');
    assert.equal((await row(suffix)).version,2);assert.equal((await counts())[0],c[0]);assert.equal((await counts())[1],c[1]);
  }
  checks.push('commit ACK loss and temporarily unavailable receipt recover after reconnect without second update/receipt/outbox');
  await seed('trace');const traceResponse=await(await mf.getWorker('expenses')).fetch('https://expenses/__test/trace');assert.equal(traceResponse.status,200);const trace=await traceResponse.json();
  assert(trace.live && trace.pure.ok && trace.report.result.ok);
  for(const step of ['authorize-withdrawal','require-pending-approval','withdraw'])assert(trace.report.attempt.trace.some(r=>r.step===step&&r.status==='ok'));
  assert(trace.report.observations.some(r=>r.step==='withdraw'&&r.input.step==='withdraw'&&r.input.version===1&&r.result.ok&&r.result.kind==='withdrawn'));
  assert(!JSON.stringify(trace.report.observations).includes('Travel'));
  checks.push('pure Workflow independent of Application; internal trace, selected capture and in-flight notifications');
  await seed('shared');await seed('shared','submitted',west,'outsider');
  const sharedResponse=await(await mf.getWorker('expenses')).fetch('https://expenses/__test/shared');assert.equal(sharedResponse.status,200);const shared=await sharedResponse.json();assert(shared.every(r=>r.ok));
  assert.equal((await row('shared')).withdrawnBy,'employee');assert.equal((await row('shared',west)).withdrawnBy,'outsider');
  assert.equal((await row('shared')).withdrawalReason,'East request');assert.equal((await row('shared',west)).withdrawalReason,'West request');
  assert.equal((await snapshot(west,'receipts')).length,1);assert.equal((await snapshot(west,'outbox')).length,1);
  checks.push('one Application concurrently isolates authenticated host actors, same request/id, inputs and two persistent D1 targets');
  // Existing one-stage and two-stage rules still execute unchanged.
  await seed('single','draft');await db.prepare('UPDATE expenses SET value=json_set(value,\'$.amount\',99999) WHERE id=\'single\'').run();
  await post('single','submit','single-submit');assert.equal((await post('single','approve','single-approve',2,'manager')).value.kind,'approved');
  await seed('dual','draft');await post('dual','submit','dual-submit');assert.equal((await post('dual','approve','dual-manager',2,'manager')).value.kind,'manager-approved');
  assert.equal((await post('dual','finance-approve','dual-finance',3,'finance')).value.kind,'approved');
  checks.push('existing single-stage and manager-then-finance approval semantics preserved');
  console.log(JSON.stringify({checks}));writeFileSync(join(workspace,'checks.json'),JSON.stringify({package:'koyuki@0.1.0-alpha.8',checks},null,2));
  writeFileSync(join(root,'artifacts/expense-withdrawal-latest.txt'),workspace+'\n');
} finally {if(mf)await mf.dispose();}
