import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createSyncTransaction, TransactionFailure, workflow, transition, ok, err } from '../packages/koyuki/src/index.js';
import { SqliteTagRepository } from './tags/sqlite.js';
import { createTagEvent } from './tags/events.js';
import { draftExpense, validateSubmission, submit, type Change } from './expenses/domain.js';
import { SqliteAudit } from './adapters/sqlite-audit.js';

const identity = { actorId: 'authenticated-owner', operationId: 'request-1', definitionVersion: 'v1', occurredAt: '2026-12-04T00:00:00.000Z' };
function database(t: { after(fn: () => void): void }) {
  const dir = mkdtempSync(join(tmpdir(), 'koyuki-atomic-history-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'state.sqlite');
}

test('tag history failure rolls back state, group version and receipt; successful replay adds no audit', async t => {
  const path = database(t), repository = new SqliteTagRepository(path, { audit: { identity: () => identity } });
  t.after(() => repository.close());
  const db = new DatabaseSync(path); t.after(() => db.close());
  const loaded = await repository.loadCreate({ groupId: 'g', label: 'Planning', icon: null }); assert(loaded.ok);
  const decision = transition(createTagEvent).run(loaded.value); assert(decision.ok);
  db.exec("CREATE TRIGGER reject_audit BEFORE INSERT ON koyuki_audit BEGIN SELECT RAISE(ABORT, 'history unavailable'); END");
  assert.deepEqual(await repository.saveCreated(decision.value), err({ kind: 'RepositoryUnavailable' }));
  assert.equal(db.prepare('SELECT count(*) AS n FROM tags').get()?.n, 0);
  assert.equal(db.prepare('SELECT version FROM groups WHERE id=?').get('g')?.version, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM mutation_receipts').get()?.n, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM koyuki_audit').get()?.n, 0);
  db.exec('DROP TRIGGER reject_audit');
  const saved = await repository.saveCreated(decision.value); assert(saved.ok);
  assert.deepEqual(await repository.saveCreated(decision.value), saved);
  assert.equal(db.prepare('SELECT count(*) AS n FROM tags').get()?.n, 1);
  assert.equal(db.prepare('SELECT count(*) AS n FROM mutation_receipts').get()?.n, 1);
  assert.equal(db.prepare('SELECT count(*) AS n FROM koyuki_audit').get()?.n, 1);
  const record: unknown = JSON.parse(String(db.prepare('SELECT record_json FROM koyuki_audit').get()?.record_json));
  assert.deepEqual(record, { schema: 'koyuki.audit.v1', operation: 'tag.create.v1', ...identity,
    targetType: 'tag', targetId: decision.value.data.id, beforeVersion: null, afterVersion: 1 });
});

test('expense domain decision uses the same transaction and audit boundary without changing its rules', t => {
  const db = new DatabaseSync(database(t)); t.after(() => db.close());
  db.exec('CREATE TABLE expenses(id TEXT PRIMARY KEY, version INTEGER NOT NULL, state TEXT NOT NULL)');
  const audit = new SqliteAudit(db, { identity: () => identity });
  const tx = createSyncTransaction({ begin: () => { db.exec('BEGIN IMMEDIATE'); }, commit: () => { db.exec('COMMIT'); }, rollback: () => { db.exec('ROLLBACK'); } });
  const draft = draftExpense({ id: 'expense-1', owner: identity.actorId, amount: 1000, receipt: true }); assert(draft.ok);
  db.prepare('INSERT INTO expenses VALUES(?,?,?)').run(draft.value.id, 1, JSON.stringify(draft.value));
  const decision = workflow('validate-submission', validateSubmission).then('submit', submit).run({ current: draft.value,
    actor: { id: identity.actorId, role: 'employee', active: true }, input: { id: draft.value.id, expectedVersion: 1 } });
  assert(decision.ok);
  const save = (change: Change) => tx.run(() => {
    const updated = db.prepare('UPDATE expenses SET version=?,state=? WHERE id=? AND version=?').run(change.next.version, JSON.stringify(change.next), change.next.id, change.expectedVersion);
    if (updated.changes !== 1) return err('Conflict' as const);
    audit.append('expense.submit.v1', { targetType: 'expense', targetId: change.next.id, beforeVersion: change.expectedVersion, afterVersion: change.next.version });
    return ok(change.next);
  });
  db.exec("CREATE TRIGGER reject_audit BEFORE INSERT ON koyuki_audit BEGIN SELECT RAISE(ABORT, 'history unavailable'); END");
  assert.throws(() => save(decision.value), error => error instanceof TransactionFailure && error.phase === 'work' && error.outcome === 'rolled-back');
  assert.equal(db.prepare('SELECT state FROM expenses').get()?.state, JSON.stringify(draft.value));
  assert.equal(db.prepare('SELECT count(*) AS n FROM koyuki_audit').get()?.n, 0);
  db.exec('DROP TRIGGER reject_audit');
  assert.deepEqual(save(decision.value), ok(decision.value.next));
  assert.deepEqual(save(decision.value), err('Conflict'));
  assert.equal(db.prepare('SELECT version FROM expenses').get()?.version, 2);
  assert.equal(db.prepare('SELECT count(*) AS n FROM koyuki_audit').get()?.n, 1);
  const record: unknown = JSON.parse(String(db.prepare('SELECT record_json FROM koyuki_audit').get()?.record_json));
  assert.deepEqual(record, { schema: 'koyuki.audit.v1', operation: 'expense.submit.v1', ...identity,
    targetType: 'expense', targetId: draft.value.id, beforeVersion: 1, afterVersion: 2 });
});

test('an unaudited writer cannot silently update a database where audit has been enabled', async t => {
  const path = database(t), audited = new SqliteTagRepository(path, { audit: { identity: () => identity } });
  audited.close();
  const repository = new SqliteTagRepository(path); t.after(() => repository.close());
  const loaded = await repository.loadCreate({ groupId: 'g', label: 'Planning', icon: null }); assert(loaded.ok);
  const decision = transition(createTagEvent).run(loaded.value); assert(decision.ok);
  assert.deepEqual(await repository.saveCreated(decision.value), err({ kind: 'RepositoryUnavailable' }));
  const db = new DatabaseSync(path); t.after(() => db.close());
  for (const table of ['tags', 'mutation_receipts', 'koyuki_audit']) assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n, 0);
  assert.equal(db.prepare('SELECT version FROM groups WHERE id=?').get('g')?.version, 0);
});


test('separate tag writers with the same group snapshot commit one state, receipt and audit', async t => {
  const path = database(t);
  const repository = new SqliteTagRepository(path, { audit: { identity: () => identity } });
  repository.close();
  function writer(label: string) {
    const code = `
      import assert from 'node:assert/strict';
      import { once } from 'node:events';
      import { SqliteTagRepository } from ${JSON.stringify(new URL('./tags/sqlite.ts', import.meta.url).href)};
      import { transition } from ${JSON.stringify(new URL('../packages/koyuki/src/index.ts', import.meta.url).href)};
      import { createTagEvent } from ${JSON.stringify(new URL('./tags/events.ts', import.meta.url).href)};
      const repo = new SqliteTagRepository(${JSON.stringify(path)}, { audit: { identity: () => (${JSON.stringify({ ...identity, operationId: label })}) } });
      const loaded = await repo.loadCreate({ groupId: 'g', label: ${JSON.stringify(label)}, icon: null }); assert(loaded.ok);
      const decision = transition(createTagEvent).run(loaded.value); assert(decision.ok);
      const go = once(process, 'message'); process.send('ready'); await go;
      const result = await repo.saveCreated(decision.value); repo.close();
      console.log(JSON.stringify(result)); process.disconnect();
    `;
    const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    let output = '', diagnostics = '';
    assert(child.stdout && child.stderr);
    child.stdout.on('data', chunk => { output += String(chunk); });
    child.stderr.on('data', chunk => { diagnostics += String(chunk); });
    const timer = setTimeout(() => child.kill('SIGKILL'), 15000);
    t.after(() => { clearTimeout(timer); if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
    const message = once(child, 'message').then(([value]) => { assert.equal(value, 'ready'); });
    const done = once(child, 'close').then(([code]) => {
      clearTimeout(timer); assert.equal(code, 0, diagnostics);
      const result: unknown = JSON.parse(output);
      assert(result !== null && typeof result === 'object' && 'ok' in result && typeof result.ok === 'boolean');
      return result;
    });
    const ready = Promise.race([message, done.then(() => { throw new Error('Writer exited before readiness'); })]);
    void ready.catch(() => {}); void done.catch(() => {});
    return { ready, done, go: () => child.send('go') };
  }
  const a = writer('A'), b = writer('B');
  await Promise.all([a.ready, b.ready]); a.go(); b.go();
  const results = await Promise.all([a.done, b.done]);
  assert.equal(results.filter(result => result.ok).length, 1);
  assert.deepEqual(results.find(result => !result.ok), err({ kind: 'SaveConflict' }));
  const db = new DatabaseSync(path); t.after(() => db.close());
  for (const table of ['tags', 'mutation_receipts', 'koyuki_audit']) assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n, 1);
  assert.equal(db.prepare('SELECT version FROM groups WHERE id=?').get('g')?.version, 1);
});
