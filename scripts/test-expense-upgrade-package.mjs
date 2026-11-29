import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
const root = resolve(import.meta.dirname, '..'), workspace = mkdtempSync(join(tmpdir(), 'koyuki-expense-upgrade-'));
console.log('Upgrade workspace:', workspace);
function run(command, args, cwd = workspace) {
  const p = spawnSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  assert.equal(p.status, 0, `${command} ${args.join(' ')}\n${p.stdout}\n${p.stderr}`); return p.stdout;
}
const archive = join(workspace, 'alpha7-source.tar');
const bytes = spawnSync('git', ['archive', '3a49b64', 'examples/expenses-workers'], { cwd: root }).stdout;
writeFileSync(archive, bytes); mkdirSync(join(workspace, 'old')); run('tar', ['-xf', archive, '-C', join(workspace, 'old')]);
const old = join(workspace, 'old/examples/expenses-workers'), current = join(workspace, 'current');
cpSync(join(root, 'examples/expenses-workers'), current, { recursive: true, filter: p => !p.split('/').some(part => part === 'node_modules' || part === '.wrangler') });
for (const path of [old, current]) {
  const m = JSON.parse(readFileSync(join(path, 'package.json'))); m.devDependencies.tsx = '4.23.15';
  writeFileSync(join(path, 'package.json'), JSON.stringify(m)); run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund'], path);
}
assert.equal(JSON.parse(readFileSync(join(old, 'node_modules/koyuki/package.json'))).version, '0.1.0-alpha.7');
assert.equal(JSON.parse(readFileSync(join(current, 'node_modules/koyuki/package.json'))).version, '0.1.0-alpha.8');
assert.deepEqual(JSON.parse(readFileSync(join(current, 'notifications-backup.wrangler.jsonc'))).d1_databases.map(({binding,database_name,database_id})=>({binding,database_name,database_id})), JSON.parse(readFileSync(join(current, 'notifications/wrangler.jsonc'))).d1_databases.map(({binding,database_name,database_id})=>({binding,database_name,database_id})));
cpSync(join(root, 'scripts/fixtures/expense-upgrade-probe.ts'), join(current, 'upgrade-probe.ts'));
run('npx', ['wrangler', 'types'], current);
run('npx', ['wrangler', 'types', '--config', 'notifications/wrangler.jsonc', 'notifications/worker-configuration.d.ts', '--env-interface', 'NotificationEnv', '--include-main-module=false'], current);
writeFileSync(join(current, 'upgrade-public.ts'), "export * from './upgrade/migration.js'; export * from './legacy-recovery.js';\n");
for (const version of ['7.0.2', '6.0.3']) {
  if (version === '6.0.3') run('npm', ['install', '--save-dev', `typescript@${version}`, '--ignore-scripts', '--no-audit', '--no-fund'], current);
  run('npx', ['tsc'], current); run('npx', ['tsc', '-p', 'notifications/tsconfig.json'], current);
  const typeFiles=run('npx',['tsc','--listFilesOnly'],current)+run('npx',['tsc','-p','notifications/tsconfig.json','--listFilesOnly'],current);
  assert(!typeFiles.includes('lib.dom.d.ts')&&!typeFiles.includes('@types/node/')&&!typeFiles.includes('/effect/dist/'));
  run('npx', ['tsc', '--noEmit', 'false', '--declaration', '--emitDeclarationOnly', '--outDir', `declarations-${version}`], current);
  writeFileSync(join(current, 'declaration-client.ts'), `import {planExpenseUpgrade} from './declarations-${version}/upgrade/migration.js'; export const plan: typeof planExpenseUpgrade = planExpenseUpgrade;\n`);
  run('npx', ['tsc'], current); console.log('Upgrade public imports/declarations TS', version, 'passed');
}
async function bundle(path) { return (await build({ entryPoints: [path], bundle: true, platform: 'browser', format: 'esm', write: false })).outputFiles[0].text; }
const bundles = { old: await bundle(join(old, 'worker.ts')), current: await bundle(join(current, 'worker.ts')), receiverOld: await bundle(join(old, 'notifications/worker.ts')), receiver: await bundle(join(current, 'notifications/worker.ts')), maintenance: await bundle(join(current, 'upgrade-probe.ts')) };
const require = createRequire(join(current, 'node_modules/wrangler/package.json')), platform = require('miniflare');
const consumer = createRequire(join(current, 'package.json')), jwt = await import(consumer.resolve('hono/jwt'));
const secret = crypto.randomUUID() + crypto.randomUUID();
const token = async actor => jwt.sign({ sub: actor, iss: 'expense-auth', aud: 'expenses', exp: Math.floor(Date.now() / 1000) + 1800 }, secret, 'HS256');
const tokens = Object.fromEntries(await Promise.all(['employee', 'manager', 'outsider', 'finance'].map(async actor => [actor, await token(actor)])));
let mf, db, inbox, failDelivery = false, loseAck = false;
const statePath = join(workspace, 'state');
async function start(legacy) {
  if (mf) await mf.dispose();
  const base = { modules: true, compatibilityDate: '2026-11-28', compatibilityFlags: ['no_nodejs_compat', 'no_nodejs_compat_v2'] };
  const options = { resourcePersistencePath: statePath, workers: [
    { ...base, name: 'expenses', script: legacy ? bundles.old : bundles.current, d1Databases: { DB: 'expense-upgrade-db' }, bindings: { AUTH_SECRET: secret, JWT_ISSUER: 'expense-auth', JWT_AUDIENCE: 'expenses' }, serviceBindings: { NOTIFICATIONS: async request => {
      if (failDelivery) return new Response(null, { status: 503 });
      const response = await (await mf.getWorker('notifications')).fetch(request);
      if (loseAck && response.ok) { loseAck = false; await response.body?.cancel(); return new Response(null, { status: 503 }); } return response;
    } } },
    { ...base, name: 'notifications', script: legacy ? bundles.receiverOld : bundles.receiver, d1Databases: { INBOX: 'expense-upgrade-inbox' } },
    { ...base, name: 'maintenance', script: bundles.maintenance, d1Databases: { DB: 'expense-upgrade-db' } },
  ] };
  mf = new platform.Miniflare(platform.convertV4MiniflareOptions ? { ...platform.convertV4MiniflareOptions(options), telemetry: { enabled: false } } : options);
  db = await mf.getD1Database('DB', 'expenses'); inbox = await mf.getD1Database('INBOX', 'notifications');
}
async function request(id, action, actor, requestId, expectedVersion, reason = '') {
  return (await mf.getWorker('expenses')).fetch(`https://expenses/expenses/${id}/${action}`, { method: 'POST', headers: { Authorization: `Bearer ${tokens[actor]}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId, expectedVersion, reason }) });
}
async function maintenance(action, status = 200) { const r = await (await mf.getWorker('maintenance')).fetch(`https://maintenance/${action}`); const body = await r.json(); assert.equal(r.status, status, JSON.stringify(body)); return body; }
async function saved(id) { return JSON.parse((await db.prepare('SELECT value FROM expenses WHERE id=?').bind(id).first()).value); }
async function snapshot(database, table) { return (await database.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()).results; }
async function scheduled() { assert.equal((await (await mf.getWorker('expenses')).scheduled({ cron: '*/5 * * * *' })).outcome, 'ok'); }
const checks = [];
try {
  await start(true);
  const sql = path => readFileSync(path, 'utf8').replace(/--[^\n]*/g, '').replace(/\s+/g, ' ');
  await db.exec(sql(join(old, 'migrations/0001_expenses.sql'))); await inbox.exec(sql(join(old, 'notifications/migrations/0001_inbox.sql')));
  // Only draft seed data is constructed here. Every historical submitted,
  // approved, returned, receipt and event is produced by the real alpha.7 app.
  for (const id of ['approved', 'high', 'returned', 'draft', 'ack']) {
    const value = { id, owner: 'employee', manager: 'manager', amount: 200000, purpose: 'travel', version: 1, kind: 'draft' };
    await db.prepare('INSERT INTO expenses VALUES(?,?,?)').bind(id, 1, JSON.stringify(value)).run();
    if (id === 'draft') continue;
    if (id === 'ack') { failDelivery = true; }
    assert.equal((await request(id, 'submit', 'employee', `${id}-submit`, 1)).status, 200);
    if (id === 'approved') assert.equal((await request(id, 'approve', 'manager', `${id}-approve`, 2)).status, 200);
    if (id === 'returned') assert.equal((await request(id, 'return', 'manager', `${id}-return`, 2, 'fix')).status, 200);
  }
  const receiptBefore = await snapshot(db, 'receipts');
  const oldEvent = (await snapshot(db, 'outbox'))[0];
  const oldInbox = await snapshot(inbox, 'inbox');
  await maintenance('stop'); await maintenance('apply', 500);
  assert.equal((await db.prepare('SELECT model FROM expense_upgrade').first()).model, 7);
  assert.equal((await request('draft', 'submit', 'employee', 'blocked', 1)).status, 503);
  failDelivery = false; loseAck = true; await scheduled();
  const count = (await snapshot(inbox, 'inbox')).length; await scheduled(); assert.equal((await snapshot(inbox, 'inbox')).length, count);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM outbox WHERE delivered=0').first()).n, 0);
  checks.push('real alpha.7 app/registry generates old states, receipts, canonical inbox and events; DB stop and ACK-loss drain');
  // Export application tables without executing the receipt/inbox triggers on restore.
  // CREATE triggers only after loading their already-committed rows.
  const quote = value => typeof value === 'number' ? String(value) : "'" + String(value).replaceAll("'", "''") + "'";
  async function backupSql(database, source, tables, trigger) {
    const text = readFileSync(source, 'utf8'), at = text.indexOf('CREATE TRIGGER ' + trigger);
    assert(at >= 0);
    let output = text.slice(0, at);
    for (const table of tables) for (const row of await snapshot(database, table))
      output += `INSERT INTO ${table}(${Object.keys(row).join(',')}) VALUES(${Object.values(row).map(quote).join(',')});\n`;
    return output + text.slice(at);
  }
  const backupPath = join(workspace, 'expenses-backup.sql'), notificationBackup = join(workspace, 'inbox-backup.sql');
  writeFileSync(backupPath, await backupSql(db, join(old, 'migrations/0001_expenses.sql'), ['expenses', 'receipts', 'outbox'], 'commit_expense'));
  writeFileSync(notificationBackup, await backupSql(inbox, join(old, 'notifications/migrations/0001_inbox.sql'), ['inbox', 'notifications'], 'record_notification'));
  // Synchronous Wrangler subprocesses block this process for tens of seconds.
  // Do not retain an idle Miniflare proxy socket across that interval: undici
  // can reuse a connection the server has already closed (UND_ERR_SOCKET).
  // Preserve table expectations, stop the Worker, then reconnect to its durable
  // storage after the CLI phase. No business command is retried.
  const cliExpected = {};
  for (const table of ['expenses', 'receipts', 'outbox']) cliExpected[table] = await snapshot(db, table);
  for (const table of ['inbox', 'notifications']) cliExpected[table] = await snapshot(inbox, table);
  await mf.dispose(); mf = undefined;
  // Actual documented local CLI restore + maintenance, in a new storage path.
  const cliState = join(current, '.wrangler/state');
  run('npx', ['wrangler', 'd1', 'execute', 'koyuki-expenses', '--local', '--file', backupPath, '--persist-to', cliState], current);
  run('npx', ['wrangler', 'd1', 'execute', 'expense-notifications', '--config', 'notifications/wrangler.jsonc', '--local', '--file', notificationBackup, '--persist-to', cliState], current);
  const cliRows = (directory, state, table, notification = false) => JSON.parse(run('npx', ['wrangler', 'd1', 'execute', notification ? 'expense-notifications' : 'koyuki-expenses', ...(notification ? ['--config', 'notifications/wrangler.jsonc'] : []), '--local', '--command', `SELECT * FROM ${table} ORDER BY rowid`, '--persist-to', state, '--json'], directory))[0].results;
  for (const table of ['expenses', 'receipts', 'outbox']) assert.deepEqual(cliRows(current, cliState, table), cliExpected[table]);
  for (const table of ['inbox', 'notifications']) assert.deepEqual(cliRows(current, cliState, table, true), cliExpected[table]);
  console.log(run('npx', ['tsx', 'upgrade/cli.mjs', 'stop', '--persist-to', join(cliState, 'v3')], current));
  const exportExpense = join(workspace, 'wrangler-expenses-backup.sql'), exportInbox = join(workspace, 'wrangler-inbox-backup.sql');
  run('npx', ['wrangler', 'd1', 'export', 'koyuki-expenses', '--local', '--output', exportExpense], current);
  run('npx', ['wrangler', 'd1', 'export', 'expense-notifications', '--config', 'notifications-backup.wrangler.jsonc', '--local', '--output', exportInbox], current);
  const restoreProject = join(workspace, 'restore-check');
  cpSync(current, restoreProject, { recursive: true, filter: p => !p.split('/').some(part => part === 'node_modules' || part === '.wrangler') });
  // Use the installed tool executable while cwd/config/persistence point only at the restore copy.
  const restoreRun = args => run(process.execPath, [join(current, 'node_modules/wrangler/bin/wrangler.js'), ...args], restoreProject);
  restoreRun(['d1', 'execute', 'koyuki-expenses', '--local', '--file', exportExpense]);
  restoreRun(['d1', 'execute', 'expense-notifications', '--config', 'notifications-backup.wrangler.jsonc', '--local', '--file', exportInbox]);
  for (const table of ['expenses', 'receipts', 'outbox']) {
    const restored = JSON.parse(restoreRun(['d1', 'execute', 'koyuki-expenses', '--local', '--command', `SELECT * FROM ${table} ORDER BY rowid`, '--json']))[0].results;
    assert.deepEqual(restored, cliExpected[table]);
  }
  for (const table of ['inbox', 'notifications']) {
    const restored = JSON.parse(restoreRun(['d1', 'execute', 'expense-notifications', '--config', 'notifications-backup.wrangler.jsonc', '--local', '--command', `SELECT * FROM ${table} ORDER BY rowid`, '--json']))[0].results;
    assert.deepEqual(restored, cliExpected[table]);
  }
  const restoredState = JSON.parse(restoreRun(['d1', 'execute', 'koyuki-expenses', '--local', '--command', 'SELECT model,writes FROM expense_upgrade', '--json']))[0].results;
  assert.deepEqual(restoredState, [{ model: 7, writes: 0 }]);
  console.log(run('npx', ['tsx', 'upgrade/cli.mjs', 'resume-legacy', '--persist-to', join(restoreProject, '.wrangler/state/v3')], current));
  writeFileSync(join(old, 'verify-restored.mjs'), `import * as v from 'valibot';
import {getPlatformProxy} from 'wrangler';
import {createExpenseApp,approval} from './application.tsx';
import {D1Expenses} from './repository.ts';
import {ActorSchema,RequestSchema} from './domain.ts';
const p=await getPlatformProxy({configPath:${JSON.stringify(join(old, 'wrangler.jsonc'))},persist:{path:${JSON.stringify(join(restoreProject, '.wrangler/state/v3'))}},remoteBindings:false,envFiles:[]});
try {
 const report=await createExpenseApp(new D1Expenses(p.env.DB),v.parse(ActorSchema,{id:'manager'})).executeDetailed(approval,v.parse(RequestSchema,{id:'high',requestId:'restored-approve',expectedVersion:2}));
 if(!report.result.ok||report.result.value.value.kind!=='approved')throw Error('RestoredLegacyOperationFailed');
 console.log('Legacy backup restored and old operation succeeded.');
}finally{await p.dispose();}`);
  assert(run('npx', ['tsx', 'verify-restored.mjs'], old).includes('Legacy backup restored and old operation succeeded.'));
  const persistedV3 = join(cliState, 'v3'), cliPlan = join(workspace, 'cli-plan.json');
  for (const action of ['plan', 'apply', 'resume']) {
    console.log(run('npx', ['tsx', 'upgrade/cli.mjs', action, '--persist-to', persistedV3, ...(['plan', 'apply'].includes(action) ? ['--plan', cliPlan] : [])], current));
  }
  assert.equal(JSON.parse(readFileSync(cliPlan)).entries.length, 5);
  const cliStatus = run('npx', ['wrangler', 'd1', 'execute', 'koyuki-expenses', '--local', '--command', 'SELECT model,writes FROM expense_upgrade', '--persist-to', cliState, '--json'], current);
  assert(cliStatus.includes('"model": 8') && cliStatus.includes('"writes": 1'), cliStatus);
  checks.push('SQL backup restores committed tables without firing business triggers; real Wrangler local CLI stop/plan/apply/resume uses the same restored DB');
  await start(true);
  for (const table of ['expenses', 'receipts', 'outbox']) assert.deepEqual(await snapshot(db, table), cliExpected[table]);
  for (const table of ['inbox', 'notifications']) assert.deepEqual(await snapshot(inbox, table), cliExpected[table]);
  const before = await snapshot(db, 'expenses'), eventsBefore = await snapshot(db, 'outbox'), inboxBefore = await snapshot(inbox, 'inbox');
  await db.prepare("CREATE TRIGGER upgrade_test_failure BEFORE UPDATE OF value ON expenses WHEN NEW.id='high' BEGIN SELECT RAISE(ABORT,'injected_upgrade_failure'); END").run();
  await maintenance('apply', 500); assert.deepEqual(await snapshot(db, 'expenses'), before); assert.equal((await db.prepare('SELECT model FROM expense_upgrade').first()).model, 7);
  await db.prepare('DROP TRIGGER upgrade_test_failure').run();
  const rawHigh = before.find(x => x.id === 'high');
  for (const bad of [
    { ...JSON.parse(rawHigh.value), unexpected: 1 }, { ...JSON.parse(rawHigh.value), kind: 'unknown' },
    { ...JSON.parse(rawHigh.value), amount: -1 }, { ...JSON.parse(rawHigh.value), id: 'wrong' },
    { ...JSON.parse(rawHigh.value), version: 99 },
  ]) {
    await db.prepare('UPDATE expenses SET value=? WHERE id=?').bind(JSON.stringify(bad), 'high').run();
    await maintenance('plan', 500); assert.equal((await db.prepare('SELECT model FROM expense_upgrade').first()).model, 7);
  }
  await db.prepare('UPDATE expenses SET value=? WHERE id=?').bind(rawHigh.value, 'high').run();
  // Unlike /apply (which replans), send a previously obtained snapshot verbatim.
  const stalePlan = await maintenance('plan');
  await db.prepare('UPDATE expenses SET value=? WHERE id=?').bind(JSON.stringify({ ...JSON.parse(rawHigh.value), purpose: 'changed after plan' }), 'high').run();
  const changedSnapshot = await snapshot(db, 'expenses');
  const staleResponse = await (await mf.getWorker('maintenance')).fetch('https://maintenance/apply-plan', { method: 'POST', body: JSON.stringify(stalePlan) });
  assert.equal(staleResponse.status, 500); assert.match((await staleResponse.json()).error, /ExpenseUpgradePlanChanged/);
  assert.deepEqual(await snapshot(db, 'expenses'), changedSnapshot);
  assert.equal((await db.prepare('SELECT model FROM expense_upgrade').first()).model, 7);
  await db.prepare('UPDATE expenses SET value=? WHERE id=?').bind(rawHigh.value, 'high').run();
  assert.equal((await maintenance('apply')).result, 'applied'); assert.equal((await maintenance('apply')).result, 'already-applied');
  assert.deepEqual(await snapshot(db, 'receipts'), receiptBefore); assert.deepEqual(await snapshot(db, 'outbox'), eventsBefore);
  assert.deepEqual((await snapshot(inbox, 'inbox')).slice(0, inboxBefore.length), inboxBefore);
  assert.deepEqual((await saved('high')).route, { kind: 'manager-only' }); assert.deepEqual((await saved('approved')).approval, { kind: 'manager-only' });
  for (const oldRow of before) {
    const original = JSON.parse(oldRow.value), migrated = await saved(oldRow.id);
    assert.deepEqual(migrated, original.kind === 'submitted' ? { ...original, route: { kind: 'manager-only' } } : original.kind === 'approved' ? { ...original, approval: { kind: 'manager-only' } } : original);
    if (original.kind === 'draft' || original.kind === 'returned') assert.equal((await db.prepare('SELECT value FROM expenses WHERE id=?').bind(oldRow.id).first()).value, oldRow.value);
  }
  checks.push('stale plan rejected without mutation; whole preflight rejects unknown fields; mid-update failure rolls back states/marker; atomic apply/reapply preserves historical bytes');
  await maintenance('resume');
  // The actual old Worker is still running: the permanent DB fence rejects it.
  assert.equal((await request('draft', 'submit', 'employee', 'old-after-upgrade', 1)).status, 503);
  assert.equal((await saved('draft')).version, 1);
  await db.prepare('DELETE FROM expense_upgrade WHERE id=1').run();
  assert.equal((await request('draft', 'submit', 'employee', 'missing-marker', 1)).status, 503);
  assert.equal((await saved('draft')).version, 1);
  await db.prepare('INSERT INTO expense_upgrade VALUES(1,8,1)').run();
  await assert.rejects(db.prepare('INSERT INTO expenses VALUES(?,?,?)').bind('old-format', 1, JSON.stringify({ ...JSON.parse(rawHigh.value), id: 'old-format', version: 1 })).run(), /legacy_expense_format_rejected/);
  await start(false);
  const recoveryStates = await snapshot(db, 'expenses'), recoveryOutbox = await snapshot(db, 'outbox'), recoveryInbox = await snapshot(inbox, 'inbox'), recoveryNotifications = await snapshot(inbox, 'notifications');
  const recovery = await request('high', 'legacy-receipts/submit', 'employee', 'high-submit', 1);
  assert.equal(recovery.status, 200); assert.equal((await recovery.json()).value.route, undefined);
  assert.equal((await request('approved', 'legacy-receipts/approve', 'manager', 'approved-approve', 2)).status, 200);
  assert.equal((await request('returned', 'legacy-receipts/return', 'manager', 'returned-return', 2, 'fix')).status, 200);
  assert.equal((await request('returned', 'legacy-receipts/return', 'manager', 'returned-return', 2)).status, 409);
  assert.equal((await request('high', 'legacy-receipts/submit', 'outsider', 'high-submit', 1)).status, 404);
  assert.equal((await request('high', 'legacy-receipts/approve', 'employee', 'high-submit', 1)).status, 409);
  assert.equal((await request('high', 'legacy-receipts/submit', 'employee', 'high-submit', 2)).status, 409);
  assert.equal((await request('high', 'submit', 'employee', 'high-submit', 1)).status, 409);
  await db.prepare('ALTER TABLE receipts RENAME TO receipts_offline').run();
  assert.equal((await request('high', 'legacy-receipts/submit', 'employee', 'high-submit', 1)).status, 503);
  await db.prepare('ALTER TABLE receipts_offline RENAME TO receipts').run();
  assert.equal((await request('high', 'legacy-receipts/submit', 'employee', 'missing', 1)).status, 404);
  const historical = receiptBefore.find(row => row.request_id === 'high-submit');
  await db.prepare('UPDATE receipts SET value=? WHERE actor=? AND request_id=?').bind('{}', 'employee', 'high-submit').run();
  assert.equal((await request('high', 'legacy-receipts/submit', 'employee', 'high-submit', 1)).status, 500);
  await db.prepare('UPDATE receipts SET value=? WHERE actor=? AND request_id=?').bind(historical.value, 'employee', 'high-submit').run();
  // A structurally valid but impossible historical result must not be replayed,
  // even when the event payload has been changed to agree with that result.
  for (const [id, action, requestId, reason, patch] of [
    ['approved', 'approve', 'approved-approve', '', { approvedBy: 'outsider' }],
    ['returned', 'return', 'returned-return', 'fix', { returnedBy: 'outsider' }],
    ['returned', 'return', 'returned-return', 'fix', { reason: 'different' }],
  ]) {
    const receipt = receiptBefore.find(row => row.request_id === requestId);
    const value = { ...JSON.parse(receipt.value), ...patch };
    const events = JSON.parse(receipt.events).map(event => ({ ...event, payload: value }));
    await db.prepare('UPDATE receipts SET value=?,events=? WHERE actor=? AND request_id=?').bind(JSON.stringify(value), JSON.stringify(events), 'manager', requestId).run();
    assert.equal((await request(id, `legacy-receipts/${action}`, 'manager', requestId, 2, reason)).status, 500);
    await db.prepare('UPDATE receipts SET value=?,events=? WHERE actor=? AND request_id=?').bind(receipt.value, receipt.events, 'manager', requestId).run();
  }
  const unauthenticated = await (await mf.getWorker('expenses')).fetch('https://expenses/expenses/high/legacy-receipts/submit', { method: 'POST' });
  assert.equal(unauthenticated.status, 401);
  assert.deepEqual(await snapshot(db, 'receipts'), receiptBefore);
  assert.deepEqual(await snapshot(db, 'expenses'), recoveryStates);
  assert.deepEqual(await snapshot(db, 'outbox'), recoveryOutbox);
  assert.deepEqual(await snapshot(inbox, 'inbox'), recoveryInbox);
  assert.deepEqual(await snapshot(inbox, 'notifications'), recoveryNotifications);
  checks.push('old writes rejected; authenticated read-only v1 recovery after reconnect; input/operation/actor isolation, impossible historical results rejected, all five tables unchanged by recovery, and unavailable is not missing');
  assert.equal((await request('draft', 'submit', 'employee', 'draft-new', 1)).status, 200);
  assert.equal((await saved('draft')).route.kind, 'manager-and-finance');
  const countBeforeInvalid = (await snapshot(db, 'receipts')).length;
  assert.equal((await request('approved', 'approve', 'manager', 'invalid-approved', 3)).status, 409);
  assert.equal((await snapshot(db, 'receipts')).length, countBeforeInvalid);
  assert.equal((await request('high', 'approve', 'manager', 'new-approve', 2)).status, 200); assert.equal((await saved('high')).kind, 'approved');
  assert.equal((await request('returned', 'submit', 'employee', 'resubmit', 3)).status, 200); assert.equal((await saved('returned')).route.kind, 'manager-and-finance');
  assert.equal((await request('returned', 'approve', 'manager', 'manager-new', 4)).status, 200);
  assert.equal((await request('returned', 'finance-approve', 'finance', 'finance-new', 5)).status, 200);
  const receiver = await mf.getWorker('notifications');
  const envelope = { id: oldEvent.id, type: oldEvent.type, payload: JSON.parse(oldEvent.payload) };
  const send = event => receiver.fetch('https://notifications/events', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': event.id }, body: JSON.stringify(event) });
  assert.equal((await send(envelope)).status, 200);
  assert.equal((await send({ ...envelope, payload: { ...envelope.payload, purpose: 'changed' } })).status, 409);
  assert.equal((await send({ ...envelope, type: 'expense.changed.v2', payload: { ...envelope.payload, route: { kind: 'manager-only' } } })).status, 409);
  assert.deepEqual((await snapshot(inbox, 'inbox')).slice(0, inboxBefore.length), inboxBefore);
  checks.push('legacy high-value stays one-stage; resubmission adopts finance; v1/v2 receiver preserves inbox and rejects same-ID changed content');
  await start(false); assert.equal((await request('high', 'legacy-receipts/submit', 'employee', 'high-submit', 1)).status, 200);
  assert.deepEqual((await snapshot(db, 'receipts')).slice(0, receiptBefore.length), receiptBefore);
  assert.deepEqual((await snapshot(db, 'outbox')).slice(0, eventsBefore.length), eventsBefore);
  await maintenance('stop'); await maintenance('resume-legacy', 500); await maintenance('resume');
  writeFileSync(join(workspace, 'checks.json'), JSON.stringify({ checks, oldSource: run('git', ['rev-parse', '3a49b64'], root).trim(), oldPackage: '0.1.0-alpha.7', newPackage: '0.1.0-alpha.8' }, null, 2));
  console.log(JSON.stringify({ checks })); writeFileSync(join(root, 'artifacts/expense-upgrade-package-latest.txt'), workspace + '\n');
} finally { if (mf) await mf.dispose(); }
