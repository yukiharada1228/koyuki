import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
const root = resolve(import.meta.dirname, '..');
const workspace = mkdtempSync(join(tmpdir(), 'koyuki-expenses-workers-'));
function run(cmd, args, cwd = workspace) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(r.status, 0, `${cmd} ${args.join(' ')}\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}
console.log(`Expense Workers workspace: ${workspace}`);
cpSync(join(root, 'examples/expenses-workers'), workspace, { recursive: true, filter: path => !path.includes('node_modules') });
run('npm', ['run', 'build'], root);
const packed = JSON.parse(run('npm', ['pack', '--ignore-scripts', '--pack-destination', workspace, '--json'], root))[0];
const manifest = JSON.parse(readFileSync(join(workspace, 'package.json')));
manifest.dependencies.koyuki = `file:./${packed.filename}`;
manifest.devDependencies.tsx = '4.23.15';
writeFileSync(join(workspace, 'package.json'), JSON.stringify(manifest));
run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund']);
cpSync(join(root,'scripts/fixtures/expenses-workers-probe.ts'),join(workspace,'probe.ts'));
cpSync(join(root,'scripts/fixtures/expenses-workers-faults.ts'),join(workspace,'faults.ts'));
cpSync(join(root,'scripts/fixtures/expense-dual-approval.tsx'),join(workspace,'dual-approval.tsx'));
console.log(run('npx', ['wrangler', 'types']));
console.log(run('npx', ['wrangler', 'types','--config','notifications/wrangler.jsonc','notifications/worker-configuration.d.ts','--env-interface','NotificationEnv','--include-main-module=false']));
// Public consumer and declaration client, including refusal of mixed business IDs.
writeFileSync(join(workspace, 'public-types.ts'), `import * as v from 'valibot';
import {type Result, type Execution} from 'koyuki';
import {ActorId,ExpenseId,RequestSchema,type Expense} from './domain.js';
import {createExpenseApp,approval,sendBack,type ExpenseRepository,type StorageError} from './application.js';
const actor = v.parse(ActorId,'manager');
const expense = v.parse(ExpenseId,'e1');
// @ts-expect-error ExpenseId and ActorId are distinct validated identifiers.
const mixed: typeof expense = actor;
export function infer(repository:ExpenseRepository) {
  return createExpenseApp(repository,{id:actor}).execute(approval,v.parse(RequestSchema,{id:expense,requestId:'r1',expectedVersion:1}));
}
type Equal<A,B> = (<T>()=>T extends A?1:2) extends (<T>()=>T extends B?1:2)?true:false;
const exact:Equal<Awaited<ReturnType<typeof infer>>,Result<Execution<Expense>,StorageError|'Forbidden'|'InvalidState'|{readonly kind:'ReplayInputNotCloneable'}>> = true;

export function inferSelected(repository: ExpenseRepository, managerApproval: boolean) {
  return createExpenseApp(repository,{id:actor}).executeDetailed(managerApproval ? approval : sendBack,v.parse(RequestSchema,{id:expense,requestId:'r1',expectedVersion:1}));
}
type Failure<T> = T extends {ok:false;error:infer E} ? E : never;
const exactSelectedErrors:Equal<Failure<Awaited<ReturnType<typeof inferSelected>>['result']>,StorageError|'Forbidden'|'InvalidState'|'ReasonRequired'|{readonly kind:'ReplayInputNotCloneable'}> = true;
void exactSelectedErrors;
void exact;void mixed;`);
for (const version of ['7.0.2', '6.0.3']) {
  if (version !== '7.0.2') run('npm', ['install', '--save-dev', `typescript@${version}`, '--ignore-scripts', '--no-audit', '--no-fund']);
  run('npx', ['tsc']);
  run('npx', ['tsc','-p','notifications/tsconfig.json']);
  const files = run('npx', ['tsc', '--listFilesOnly']) + run('npx',['tsc','-p','notifications/tsconfig.json','--listFilesOnly']);
  assert(!files.includes('lib.dom.d.ts') && !files.includes('@types/node/') && !files.includes('/effect/dist/'));
  writeFileSync(join(workspace, 'tsconfig.emit.json'), JSON.stringify({extends:'./tsconfig.json',compilerOptions:{noEmit:false,declaration:true,emitDeclarationOnly:true,outDir:'declarations'},include:['public-types.ts']}));
  run('npx', ['tsc', '-p', 'tsconfig.emit.json']);
  writeFileSync(join(workspace,'declaration-client.ts'), `import {infer} from './declarations/public-types.js';import type {ExpenseRepository} from './application.js';export const call=(r:ExpenseRepository)=>infer(r);`);
  run('npx', ['tsc']);
  console.log(`Public package TS ${version}: exact inference, ID refusal, declaration emit/client; no DOM/Node/Effect types.`);
  console.log(run('npx', ['tsx', 'dual-approval.tsx']));
}
const bundle = await build({ entryPoints: [join(workspace, 'probe.ts')], bundle: true, platform: 'browser', format: 'esm', write: false, metafile: true });
assert.equal(Object.values(bundle.metafile.outputs).flatMap(x => x.imports).length, 0);
assert(!Object.keys(bundle.metafile.inputs).some(x => x.includes('/src/framework/')));
const production = await build({entryPoints:[join(workspace,'worker.ts')],bundle:true,platform:'browser',format:'esm',write:false,metafile:true});
assert(!Object.keys(production.metafile.inputs).some(x=>x.endsWith('/probe.ts')||x.endsWith('/faults.ts')));
const req = createRequire(join(workspace, 'node_modules/wrangler/package.json'));
const platform = req('miniflare');
const consumerRequire = createRequire(join(workspace,'package.json'));
const jwt = await import(consumerRequire.resolve('hono/jwt'));
const secret = crypto.randomUUID() + crypto.randomUUID();
const token = async (id, extra = {}) => jwt.sign({ sub: id, iss: 'expense-auth', aud: 'expenses', exp: Math.floor(Date.now()/1000)+600, ...extra }, secret, 'HS256');
const employee = await token('employee'), manager = await token('manager'), outsider = await token('outsider');
const receiverBundle = await build({entryPoints:[join(workspace,'notifications/worker.ts')],bundle:true,platform:'browser',format:'esm',write:false,metafile:true});
assert.equal(Object.values(receiverBundle.metafile.outputs).flatMap(x=>x.imports).length,0);
assert(!Object.keys(receiverBundle.metafile.inputs).some(x=>x.includes('/src/framework/')));
let failNotification = false, loseNotificationAck = false, deliveries = [];
let mf;
const apiOptions = { name:'expenses', modules:true, script:bundle.outputFiles[0].text, compatibilityDate:'2026-11-28',compatibilityFlags:['no_nodejs_compat','no_nodejs_compat_v2'],d1Databases:{DB:'expenses-db'},bindings:{AUTH_SECRET:secret,JWT_ISSUER:'expense-auth',JWT_AUDIENCE:'expenses'},serviceBindings:{NOTIFICATIONS:async request=>{
  if(failNotification)return new Response('unavailable',{status:503});
  const body=await request.clone().json();
  const response=await (await mf.getWorker('notifications')).fetch(request);
  deliveries.push({key:request.headers.get('Idempotency-Key'),body,status:response.status});
  if(loseNotificationAck&&response.ok){loseNotificationAck=false;await response.body?.cancel();return new Response('InjectedReceiverResponseLost',{status:503});}
  return response;
}}};
const options={workers:[apiOptions,{name:'notifications',modules:true,script:receiverBundle.outputFiles[0].text,compatibilityDate:'2026-11-28',compatibilityFlags:['no_nodejs_compat','no_nodejs_compat_v2'],d1Databases:{INBOX:'notifications-db'}}],resourcePersistencePath:join(workspace,'d1-state')};
const converted=platform.convertV4MiniflareOptions?{...platform.convertV4MiniflareOptions(options),telemetry:{enabled:false}}:options;
mf=new platform.Miniflare(converted);
const checks = [];
try {
  let db = await mf.getD1Database('DB','expenses');
  let inbox=await mf.getD1Database('INBOX','notifications');
  await inbox.exec(readFileSync(join(workspace,'notifications/migrations/0001_inbox.sql'),'utf8').replace(/--[^\n]*/g,'').replace(/\s+/g,' '));
  async function scheduled(){const result=await(await mf.getWorker('expenses')).scheduled({cron:'*/5 * * * *'});assert.equal(result.outcome,'ok');}
  async function inboxCount(table){return(await inbox.prepare(`SELECT count(*) AS n FROM ${table}`).first()).n;}
  // exec is reserved for this one-off migration. Business paths use bound SQL.
  const schema = readFileSync(join(workspace,'migrations/0001_expenses.sql'),'utf8');
  // D1 exec splits newlines; trigger bodies must remain on a single line.
  await db.exec(schema.replace(/--[^\n]*/g,'').replace(/\s+/g,' '));
  async function seed(id, kind='draft', amount=1200) { await db.prepare('INSERT INTO expenses(id,version,value) VALUES(?,1,?)').bind(id,JSON.stringify({id,owner:'employee',manager:'manager',amount,purpose:'Travel',kind,version:1,...(kind==='submitted'?{route:{kind:'manager-only'}}:{})})).run(); }
  async function row(id) { return JSON.parse((await db.prepare('SELECT value FROM expenses WHERE id=?').bind(id).first()).value); }
  async function count(table) { return (await db.prepare(`SELECT count(*) AS n FROM ${table}`).first()).n; }
  async function post(id, action, body, auth=employee, status=200) {
    const response = await mf.dispatchFetch(`http://localhost/expenses/${id}/${action}`,{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:`Bearer ${auth}`}:{})},body:JSON.stringify(body)});
    const result=await response.json();assert.equal(response.status,status,JSON.stringify(result));return result;
  }
  await seed('e1');
  const request={requestId:'submit1',expectedVersion:1};
  await post('e1','submit',request,null,401);
  await post('e1','submit',request,await token('employee',{aud:'wrong'}),401);
  await post('e1','submit',request,await token('employee',{exp:1}),401);
  await post('e1','submit',{...request,actor:'manager'},employee,400);
  await post('e1','submit',{...request,expectedVersion:'1'},employee,400);
  await post('bad!','submit',request,employee,400);
  const malformed=await mf.dispatchFetch('http://localhost/expenses/e1/submit',{method:'POST',headers:{Authorization:`Bearer ${employee}`,'Content-Type':'application/json'},body:'{'});
  assert.equal(malformed.status,400);await malformed.text();
  const oversized=await mf.dispatchFetch('http://localhost/expenses/e1/submit',{method:'POST',headers:{Authorization:`Bearer ${employee}`,'Content-Type':'application/json'},body:'x'.repeat(5000)});
  assert.equal(oversized.status,413);await oversized.text();
  assert.equal(await count('receipts'),0);assert.equal(await count('outbox'),0);
  checks.push('invalid/auth input rejected before persistence');
  await post('e1','submit',request,outsider,403);
  assert.equal((await row('e1')).version,1);assert.equal(await count('receipts'),0);
  const submitted=await post('e1','submit',request);assert.equal(submitted.kind,'committed');assert.equal(submitted.value.kind,'submitted');assert.equal(submitted.value.version,2);
  const replay=await post('e1','submit',request);assert.equal(replay.kind,'replayed');assert.equal(await count('receipts'),1);assert.equal(deliveries.length,1);
  await post('e1','approve',request,employee,409); // same request ID, different operation
  await post('e1','submit',{...request,reason:'different'},employee,409);
  await post('e1','approve',{requestId:'approve1',expectedVersion:2},employee,403);
  const approved=await post('e1','approve',{requestId:'approve1',expectedVersion:2},manager);assert.equal(approved.value.approvedBy,'manager');
  assert.equal(await count('receipts'),2);assert.equal(await count('outbox'),2);
  checks.push('submit/approve, exact receipt replay and operation/input mismatch');
  const finance = await token('finance');
  await seed('high', 'draft', 100000);
  await post('high','submit',{requestId:'high-bad-policy',expectedVersion:1,policy:{kind:'manager-only'}},employee,400);
  const highSubmitted = await post('high', 'submit', {requestId:'high-submit',expectedVersion:1});
  assert.equal(highSubmitted.value.route.kind, 'manager-and-finance');
  await post('high','finance-approve',{requestId:'high-early',expectedVersion:2},finance,409);
  const highManaged=await post('high','approve',{requestId:'high-manager',expectedVersion:2},manager);
  assert.equal(highManaged.value.kind,'manager-approved');assert.equal(highManaged.value.financeApprover,'finance');
  await post('high','finance-approve',{requestId:'high-self',expectedVersion:3},employee,403);
  await post('high','finance-approve',{requestId:'high-manager-finance',expectedVersion:3},manager,403);
  const financeCounts={receipts:await count('receipts'),outbox:await count('outbox')};
  const financeApproved=await post('high','finance-approve',{requestId:'high-finance',expectedVersion:3},finance);
  assert.equal(financeApproved.value.kind,'approved');assert.equal(financeApproved.value.approvedBy,'finance');assert.equal(financeApproved.value.approval.managerApprovedBy,'manager');
  await mf.dispose();mf=new platform.Miniflare(converted);db=await mf.getD1Database('DB','expenses');inbox=await mf.getD1Database('INBOX','notifications');
  const financeReplay=await post('high','finance-approve',{requestId:'high-finance',expectedVersion:3},finance);
  assert.equal(financeReplay.kind,'replayed');assert.equal((await row('high')).version,4);
  assert.equal(await count('receipts'),financeCounts.receipts+1);assert.equal(await count('outbox'),financeCounts.outbox+1);
  await post('e1','finance-approve',{requestId:'high-finance',expectedVersion:3},finance,409);
  checks.push('high-value manager then finance approval, unauthorized/early rejection and receipt recovery after restart');
  await seed('finance-race','draft',100000);
  await post('finance-race','submit',{requestId:'fr-submit',expectedVersion:1});
  await post('finance-race','approve',{requestId:'fr-manager',expectedVersion:2},manager);
  const raceBase=await count('receipts');
  const financeRace=await Promise.all([
    mf.dispatchFetch('http://localhost/expenses/finance-race/finance-approve',{method:'POST',headers:{Authorization:`Bearer ${finance}`},body:JSON.stringify({requestId:'fr-finance',expectedVersion:3})}),
    mf.dispatchFetch('http://localhost/expenses/finance-race/return',{method:'POST',headers:{Authorization:`Bearer ${manager}`},body:JSON.stringify({requestId:'fr-return',expectedVersion:3,reason:'Fix receipt'})}),
  ]);
  assert.deepEqual(financeRace.map(r=>r.status).sort(),[200,409]);await Promise.all(financeRace.map(r=>r.text()));
  assert.equal((await row('finance-race')).version,4);assert.equal(await count('receipts'),raceBase+1);
  checks.push('finance approval versus manager return CAS has one winner');

  await seed('e2','submitted');
  await post('e2','return',{requestId:'empty-reason',expectedVersion:1},manager,422);
  assert.equal((await row('e2')).version,1);
  await post('e2','return',{requestId:'return1',expectedVersion:1,reason:'Attach receipt'},manager);
  const resubmitted=await post('e2','submit',{requestId:'resubmit1',expectedVersion:2});assert.equal(resubmitted.value.kind,'submitted');
  checks.push('return/resubmit and failed rule prevents save');
  await seed('dupe');
  const duplicate=await Promise.all([post('dupe','submit',{requestId:'dupe',expectedVersion:1}),post('dupe','submit',{requestId:'dupe',expectedVersion:1})]);
  assert.deepEqual(duplicate.map(x=>x.kind).sort(),['committed','replayed']);assert.equal((await row('dupe')).version,2);
  await seed('race','submitted');
  const race=await Promise.all([
    mf.dispatchFetch('http://localhost/expenses/race/approve',{method:'POST',headers:{Authorization:`Bearer ${manager}`},body:JSON.stringify({requestId:'race-approve',expectedVersion:1})}),
    mf.dispatchFetch('http://localhost/expenses/race/return',{method:'POST',headers:{Authorization:`Bearer ${manager}`},body:JSON.stringify({requestId:'race-return',expectedVersion:1,reason:'Return'})}),
  ]);
  assert.deepEqual(race.map(x=>x.status).sort(),[200,409]);await Promise.all(race.map(x=>x.text()));assert.equal((await row('race')).version,2);
  checks.push('concurrent identical requests save once; approve/return CAS has one winner');
  await seed('isolate-a','submitted');await seed('isolate-b','submitted');
  const isolated=await Promise.all([
    post('isolate-a','approve',{requestId:'isolated',expectedVersion:1},employee,403),
    post('isolate-b','approve',{requestId:'isolated',expectedVersion:1},manager),
  ]);
  assert.equal(isolated[1].value.id,'isolate-b');assert.equal(isolated[1].value.approvedBy,'manager');
  assert.equal((await row('isolate-a')).version,1);
  checks.push('parallel requests isolate Actor, input and persisted target');
  await seed('rollback');const before=await count('outbox');const beforeDelivery=deliveries.length;
  await db.exec("CREATE TRIGGER fail_receipt AFTER INSERT ON receipts WHEN NEW.expense_id='rollback' BEGIN SELECT RAISE(ABORT,'injected receipt failure'); END;");
  await post('rollback','submit',{requestId:'rollback',expectedVersion:1},employee,503);
  assert.equal((await row('rollback')).version,1);assert.equal(await count('outbox'),before);assert.equal(deliveries.length,beforeDelivery);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM receipts WHERE expense_id=?').bind('rollback').first()).n,0);
  await db.exec('DROP TRIGGER fail_receipt;');
  await post('rollback','submit',{requestId:'rollback',expectedVersion:1});
  checks.push('receipt failure rolls back expense and outbox; no delivery before save');
  await seed('pending');failNotification=true;
  const saved=await post('pending','submit',{requestId:'pending',expectedVersion:1});assert.equal(saved.kind,'committed');assert.equal(saved.notification,'pending');assert.equal((await row('pending')).version,2);
  failNotification=false;
  const recovered=await post('pending','submit',{requestId:'pending',expectedVersion:1});assert.equal(recovered.kind,'replayed');assert.equal(recovered.notification,'delivered');
  assert.equal((await db.prepare('SELECT count(*) AS n FROM outbox WHERE delivered=0').first()).n,0);
  checks.push('notification failure keeps business success; replay drains persisted outbox');
  // Lost HTTP response: discard body after commit, reconstruct on a later request.
  await seed('lost');await post('lost','submit',{requestId:'lost',expectedVersion:1});
  await mf.dispose();mf=new platform.Miniflare(converted);db=await mf.getD1Database('DB','expenses');inbox=await mf.getD1Database('INBOX','notifications');
  const lost=await post('lost','submit',{requestId:'lost',expectedVersion:1});assert.equal(lost.kind,'replayed');assert.equal((await row('lost')).version,2);
  checks.push('workerd restart/reconnection recovers discarded response without a second update');
  await seed('trace');
  const probeResponse=await mf.dispatchFetch('http://localhost/__probe');assert.equal(probeResponse.status,200);
  const probe=await probeResponse.json();assert.equal(probe.result.ok,true);assert.equal(probe.liveRule,true);assert.equal(probe.pure,'submitted');
  assert(probe.trace.some(x=>x.step==='check-owner'));assert(probe.trace.some(x=>x.step==='submit'));
  assert(probe.observations.some(x=>x.step==='check-owner'&&x.result===true));
  checks.push('independent pure Workflow, internal trace, selected capture and live rule notification');
  // No HTTP business request is used to drain these notifications.
  await scheduled();
  await seed('ack-lost');const beforeAck={receipts:await count('receipts'),outbox:await count('outbox')};
  const ackInput={id:'ack-lost',requestId:'ack-lost',expectedVersion:1};
  const ackResponse=await mf.dispatchFetch('http://localhost/__fault/ack',{method:'POST',body:JSON.stringify(ackInput)});
  const ack=await ackResponse.json();assert.equal(ackResponse.status,200);assert.equal(ack.result.value.kind,'replayed');assert.deepEqual(ack.evidence,{writes:1,commits:1,failedLookups:0});
  assert.equal((await row('ack-lost')).version,2);assert.equal(await count('receipts'),beforeAck.receipts+1);assert.equal(await count('outbox'),beforeAck.outbox+1);
  const ackReplay=await post('ack-lost','submit',{requestId:'ack-lost',expectedVersion:1});assert.equal(ackReplay.kind,'replayed');assert.equal(await count('receipts'),beforeAck.receipts+1);assert.equal(await count('outbox'),beforeAck.outbox+1);
  await post('ack-lost','submit',{requestId:'ack-lost',expectedVersion:1,reason:'changed'},employee,409);
  await post('ack-lost','approve',{requestId:'ack-lost',expectedVersion:1},employee,409);
  await seed('unknown');const unknownInput={id:'unknown',requestId:'unknown',expectedVersion:1};
  const unknownResponse=await mf.dispatchFetch('http://localhost/__fault/unavailable',{method:'POST',body:JSON.stringify(unknownInput)});
  const unknown=await unknownResponse.json();assert.equal(unknownResponse.status,503);assert.deepEqual(unknown.result,{ok:false,error:'StorageUnavailable'});assert.equal(unknown.evidence.writes,1);assert.equal(unknown.evidence.commits,1);assert(unknown.evidence.failedLookups>=1);
  const countsBeforeReconnect={receipts:await count('receipts'),outbox:await count('outbox')};
  await mf.dispose();mf=new platform.Miniflare(converted);db=await mf.getD1Database('DB','expenses');inbox=await mf.getD1Database('INBOX','notifications');
  const unknownRecovered=await post('unknown','submit',{requestId:'unknown',expectedVersion:1});assert.equal(unknownRecovered.kind,'replayed');
  assert.equal((await row('unknown')).version,2);assert.equal(await count('receipts'),countsBeforeReconnect.receipts);assert.equal(await count('outbox'),countsBeforeReconnect.outbox);
  checks.push('D1 commit ACK lost: receipt recovery; unavailable receipt stays unknown and reconnect does not rewrite');
  // Persistent receiver response loss: its committed notification survives.
  await seed('receiver-ack');loseNotificationAck=true;
  const notificationBase=await inboxCount('notifications');
  const pendingAck=await post('receiver-ack','submit',{requestId:'receiver-ack',expectedVersion:1});assert.equal(pendingAck.notification,'pending');
  assert.equal(await inboxCount('notifications'),notificationBase+1);
  const receiptsBeforeSchedule=await count('receipts');
  await mf.dispose();mf=new platform.Miniflare(converted);db=await mf.getD1Database('DB','expenses');inbox=await mf.getD1Database('INBOX','notifications');
  await scheduled();assert.equal(await inboxCount('notifications'),notificationBase+1);assert.equal(await count('receipts'),receiptsBeforeSchedule);
  const afterDrain=deliveries.length;await scheduled();assert.equal(deliveries.length,afterDrain);
  checks.push('receiver committed then lost response: scheduled replay after restart changes receiver once');
  // Exact same event, concurrent requests, then altered contents under its key.
  const event=deliveries.at(-1).body;
  async function receive(value){return(await mf.getWorker('notifications')).fetch('https://notifications.internal/events',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':value.id},body:JSON.stringify(value)});}
  const parallel=await Promise.all(Array.from({length:5},()=>receive({...event,id:'parallel-receiver'})));
  assert.deepEqual(parallel.map(x=>x.status).sort(),[200,200,200,200,201]);await Promise.all(parallel.map(x=>x.text()));assert.equal(await inboxCount('notifications'),notificationBase+2);
  const conflict=await receive({...event,payload:{...event.payload,purpose:'different'}});assert.equal(conflict.status,409);await conflict.text();assert.equal(await inboxCount('notifications'),notificationBase+2);
  const reordered=await receive({payload:event.payload,type:event.type,id:event.id});assert.equal(reordered.status,200);await reordered.text();
  const extra=await receive({...event,payload:{...event.payload,unexpected:true}});assert.equal(extra.status,400);await extra.text();
  checks.push('persistent receiver concurrent duplicate/key-content conflict; JSON property order is irrelevant');
  // Force more than the 20-event batch limit using real business commits.
  failNotification=true;const baseReceipts=await count('receipts');const baseInbox=await inboxCount('notifications');
  for(let i=0;i<23;i++){await seed(`batch-${i}`);const saved=await post(`batch-${i}`,'submit',{requestId:`batch-${i}`,expectedVersion:1});assert.equal(saved.kind,'committed');assert.equal(saved.notification,'pending');}
  assert.equal(await count('receipts'),baseReceipts+23);assert.equal(await inboxCount('notifications'),baseInbox);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM outbox WHERE delivered=0').first()).n,23);
  await scheduled();assert.equal(await inboxCount('notifications'),baseInbox);assert.equal(await count('receipts'),baseReceipts+23);
  failNotification=false;await scheduled();assert.equal(await inboxCount('notifications'),baseInbox+20);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM outbox WHERE delivered=0').first()).n,3);
  await scheduled();assert.equal(await inboxCount('notifications'),baseInbox+23);
  const finalDeliveries=deliveries.length;await scheduled();assert.equal(deliveries.length,finalDeliveries);
  assert.equal(await count('receipts'),baseReceipts+23);assert.equal((await row('batch-0')).version,2);
  checks.push('actual scheduled handler retries outage, drains 20 then 3, leaves successful deliveries alone');
  console.log(JSON.stringify({checks,receipts:await count('receipts'),outbox:await count('outbox'),deliveries:deliveries.length}));
} finally { await mf.dispose(); }
// Exercise the documented CLI path too: multi-config dev shares a persistence
// root, whereas a secondary config's default migration directory is different.
for(const task of ['migrate','migrate:notifications','seed'])run('npm',['run',task]);
writeFileSync(join(workspace,'.dev.vars'),`AUTH_SECRET=${secret}\n`);
const reservation=createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');
const address=reservation.address();assert(address&&typeof address==='object');const port=address.port;
await new Promise((resolve,reject)=>reservation.close(error=>error?reject(error):resolve()));
const dev=spawn('npm',['run','dev','--','--port',String(port),'--inspector-port','0'],{cwd:workspace,env:{...process.env,WRANGLER_SEND_METRICS:'false'},detached:process.platform!=='win32',stdio:['ignore','pipe','pipe']});
let devLog='';dev.stdout.on('data',x=>{devLog+=x;});dev.stderr.on('data',x=>{devLog+=x;});
const exited=once(dev,'exit');
try{
  let ready=false;
  for(let attempt=0;attempt<160;attempt++){
    assert.equal(dev.exitCode,null,devLog);
    try{const response=await fetch(`http://127.0.0.1:${port}/expenses/demo-expense/submit`,{signal:AbortSignal.timeout(500)});await response.body?.cancel();ready=response.status===401;}catch{}
    if(ready)break;await new Promise(resolve=>setTimeout(resolve,250));
  }
  assert(ready,devLog);
  for(const expected of ['committed','replayed']){
    const response=await fetch(`http://127.0.0.1:${port}/expenses/demo-expense/submit`,{method:'POST',headers:{Authorization:`Bearer ${employee}`,'Content-Type':'application/json'},body:JSON.stringify({requestId:'cli-submit',expectedVersion:1})});
    const result=await response.json();assert.equal(response.status,200,JSON.stringify(result));assert.equal(result.kind,expected);assert.equal(result.notification,'delivered');
  }
  console.log('Documented CLI migrations/seed and two-Worker dev: commit/replay/delivery passed with shared persistence.');
}finally{
  if(dev.exitCode===null){if(process.platform==='win32')dev.kill('SIGTERM');else process.kill(-dev.pid,'SIGTERM');}
  await exited;writeFileSync(join(workspace,'dev-validation.log'),devLog);
}
mkdirSync(join(root, 'artifacts'), { recursive: true });
writeFileSync(join(root,'artifacts/expenses-workers-package-latest.txt'),workspace+'\n');
console.log('Installed public package: Hono → workerd → D1 passed. No deployment or publication.');
