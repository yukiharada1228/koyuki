import * as v from 'valibot';
import { err } from 'koyuki/core';
import { D1Expenses } from './expenses/d1/repository.js';
import { parseExpense, type Actor, type Expense, type Request } from './expenses/domain.js';
import { startExpenseService, submission, approval, withdrawal } from './expenses/application.js';
import type { ExpenseRepository, Notification } from './expenses/ports.js';
import { actor, request, value } from './expenses/lesson.js';

function ensure(condition: unknown, message: string): asserts condition { if (!condition) throw Error(message); }
function identity(scope: string) {
  ensure(/^[a-z0-9-]{1,40}$/.test(scope), 'Invalid test namespace');
  return { owner: actor(scope + '-owner', 'employee'), manager: actor(scope + '-manager', 'manager') };
}
function input(scope: string, name: string, version = 1) { return request(scope + '/' + name, scope + ':' + name, version); }
async function seed(db: D1Database, request: Request, owner: Actor, manager: Actor, kind: 'draft' | 'submitted' = 'draft') {
  const expense: Expense = { id: request.id, owner: owner.id, manager: manager.id, kind, version: request.expectedVersion, amount: 1200, purpose: 'Visit' };
  ensure(parseExpense(expense).ok, 'Invalid seed');
  await db.prepare('INSERT INTO expense_lesson_expenses(id, version, value) VALUES (?, ?, ?)').bind(expense.id, expense.version, JSON.stringify(expense)).run();
}
async function counts(db: D1Database, request: Request) {
  const raw: unknown = await db.prepare('SELECT (SELECT COUNT(*) FROM expense_lesson_receipts WHERE request_id = ?) AS receipts, (SELECT COUNT(*) FROM expense_lesson_outbox WHERE request_id = ?) AS outbox, (SELECT COUNT(*) FROM expense_lesson_outbox WHERE request_id = ? AND delivered = 1) AS delivered')
    .bind(request.requestId, request.requestId, request.requestId).first();
  return v.parse(v.object({ receipts: v.number(), outbox: v.number(), delivered: v.number() }), raw);
}
async function notify(db: D1Database, event: Notification) {
  // A local receiver model records duplicate attempts but applies an id only once.
  await db.prepare('INSERT INTO fixture_inbox(id, deliveries) VALUES (?, 1) ON CONFLICT(id) DO UPDATE SET deliveries = deliveries + 1').bind(event.id).run();
}
async function service<T>(db: D1Database, who: Actor, perform: (root: Awaited<ReturnType<typeof startExpenseService>>) => Promise<T>, repository: ExpenseRepository = new D1Expenses(db), receiver = (event: Notification) => notify(db, event)) {
  const root = await startExpenseService(repository, who, receiver);
  try { return await perform(root); } finally { await root.unmountAsync(); }
}
async function stored(db: D1Database, request: Request) {
  // Inspect physical state independently of the command loader's expectedVersion.
  const row = v.parse(v.object({ value: v.string(), version: v.number() }), await db.prepare('SELECT version, value FROM expense_lesson_expenses WHERE id = ?').bind(request.id).first());
  const raw: unknown = JSON.parse(row.value);
  const expense = parseExpense(raw);
  ensure(expense.ok && expense.value.id === request.id && expense.value.version === row.version, 'Cannot reload expense');
  return expense.value;
}
async function fault(db: D1Database, request: Request, kind: string, enabled: boolean) {
  await db.prepare(enabled ? 'INSERT INTO fixture_receipt_faults(request_id, kind) VALUES (?, ?)' : 'DELETE FROM fixture_receipt_faults WHERE request_id = ? AND kind = ?')
    .bind(request.requestId, kind).run();
}

export async function verifyD1Contracts(db: D1Database, scope: string) {
  const { owner, manager } = identity(scope);
  const checks: string[] = [];
  const first = input(scope, 'approved'), second = input(scope, 'withdrawn');
  await seed(db, first, owner, manager); await seed(db, second, owner, manager);
  await service(db, owner, async root => {
    ensure(value(await root.execute(submission, first)).kind === 'submitted', 'Submission');
    ensure(value(await root.execute(submission, second)).kind === 'submitted', 'Second submission');
  });
  await service(db, manager, async root => {
    const approved = value(await root.execute(approval, request(first.id, scope + ':approve', 2)));
    ensure(approved.kind === 'approved' && approved.approvedBy === manager.id, 'Approval');
  });
  await service(db, owner, async root => {
    const withdrawn = value(await root.execute(withdrawal, request(second.id, scope + ':withdraw', 2)));
    ensure(withdrawn.kind === 'withdrawn' && withdrawn.previous.version === 2, 'Withdrawal history');
    const replay = await root.execute(submission, first);
    ensure(replay.result.ok && replay.result.value.kind === 'replayed' && replay.attempt === null && value(replay).version === 2, 'Original receipt response');
    const mismatch = await root.execute(submission, { ...first, expectedVersion: 2 });
    ensure(!mismatch.result.ok && mismatch.result.error === 'IdempotencyConflict', 'Mismatched input');
    const forbidden = await root.execute(approval, request(first.id, scope + ':forbidden', 3));
    ensure(!forbidden.result.ok && forbidden.result.error === 'Forbidden', 'Forbidden approval');
    ensure((await counts(db, request(first.id, scope + ':forbidden', 3))).receipts === 0, 'Failed rule saved');
  });
  checks.push('three operations and original receipt replay', 'input mismatch and failed rule do not save');

  const stale = input(scope, 'stale'); await seed(db, stale, owner, manager);
  await service(db, owner, async root => {
    const report = await root.execute(submission, { ...stale, expectedVersion: 2 });
    ensure(!report.result.ok && report.result.error === 'Conflict', 'Stale version became a defect');
    ensure((await counts(db, stale)).receipts === 0 && (await stored(db, stale)).version === 1, 'Stale version changed state');
  });
  checks.push('stale input is a normal conflict, never a programming defect');

  const race = input(scope, 'race', 2); await seed(db, race, owner, manager, 'submitted');
  const raceResults = await service(db, owner, ownerRoot => service(db, manager, managerRoot => Promise.all([
    ownerRoot.execute(withdrawal, request(race.id, scope + ':race-withdraw', 2)),
    managerRoot.execute(approval, request(race.id, scope + ':race-approve', 2)),
  ])));
  ensure(raceResults.filter(report => report.result.ok).length === 1, 'CAS must have one winner');
  const raceValue = await stored(db, race);
  ensure(raceValue.version === 3, 'Race advanced version twice');
  checks.push('approval/withdrawal CAS has one winner');

  const duplicate = input(scope, 'duplicate'); await seed(db, duplicate, owner, manager);
  const duplicates = await service(db, owner, firstRoot => service(db, owner, secondRoot => Promise.all([
    firstRoot.execute(submission, duplicate), secondRoot.execute(submission, duplicate),
  ])));
  ensure(duplicates.every(report => report.result.ok), 'Duplicate failed');
  ensure(duplicates.filter(report => report.result.ok && report.result.value.kind === 'committed').length === 1, 'Duplicate committed twice');
  ensure((await stored(db, duplicate)).version === 2 && (await counts(db, duplicate)).receipts === 1, 'Duplicate state/receipt');
  checks.push('simultaneous duplicate commits once');

  for (const stage of ['receipt', 'outbox']) {
    const broken = input(scope, 'fail-' + stage); await seed(db, broken, owner, manager); await fault(db, broken, stage, true);
    let notifications = 0;
    await service(db, owner, async root => {
      const failed = await root.execute(submission, broken);
      ensure(!failed.result.ok && failed.result.error === 'StorageUnavailable', 'Expected storage failure');
    }, new D1Expenses(db), async () => { notifications++; });
    ensure((await stored(db, broken)).version === 1, 'Tentative state was not rolled back');
    const rolledBack = await counts(db, broken);
    ensure(rolledBack.receipts === 0 && rolledBack.outbox === 0 && notifications === 0, 'Partial receipt/outbox escaped');
    await fault(db, broken, stage, false);
    await service(db, owner, async root => { ensure(value(await root.execute(submission, broken)).version === 2, 'Retry after rollback'); });
    checks.push(stage + ' SQL failure rolls back state, receipt and outbox');
  }

  const offline = input(scope, 'offline'); await seed(db, offline, owner, manager);
  await service(db, owner, async root => {
    const report = await root.execute(submission, offline);
    ensure(report.result.ok && report.deliveryFailures.length === 1, 'Notification failure lost committed result');
  }, new D1Expenses(db), async () => { throw Error('Receiver offline'); });
  ensure((await counts(db, offline)).delivered === 0, 'Failed notification acknowledged');
  await service(db, owner, async root => { ensure(value(await root.execute(submission, offline)).version === 2, 'Retry notification'); });
  ensure((await counts(db, offline)).delivered === 1, 'Notification did not recover');
  checks.push('notification failure retains result and durable pending delivery');

  const ack = input(scope, 'ack'); await seed(db, ack, owner, manager); await fault(db, ack, 'ack', true);
  await service(db, owner, async root => {
    const result = await root.execute(submission, ack);
    ensure(result.result.ok && result.deliveryFailures.length === 1, 'Ack failure lost result');
  });
  ensure((await counts(db, ack)).delivered === 0, 'Ack failure lost pending event');
  await fault(db, ack, 'ack', false);
  await service(db, owner, root => root.execute(submission, ack));
  const receiver = v.parse(v.object({ deliveries: v.number() }), await db.prepare('SELECT deliveries FROM fixture_inbox WHERE id = ?').bind(ack.requestId + ':expense.changed.v1').first());
  ensure(receiver.deliveries === 2 && (await counts(db, ack)).receipts === 1, 'Receiver duplicate identity');
  checks.push('lost acknowledgment redelivers same id for receiver deduplication');

  const resolved = input(scope, 'resolved'); await seed(db, resolved, owner, manager);
  const available = new D1Expenses(db); let writeCalls = 0;
  const lostButResolvable: ExpenseRepository = {
    load: input => available.load(input), lookup: (input, context) => available.lookup(input, context),
    save: async (change, context) => { writeCalls++; const result = await available.save(change, context); return result.ok ? err('StorageUnavailable') : result; },
    deliver: (input, receiver) => available.deliver(input, receiver),
  };
  await service(db, owner, async root => {
    const report = await root.execute(submission, resolved);
    ensure(report.result.ok && report.result.value.kind === 'replayed' && writeCalls === 1, 'Lost response was not resolved by receipt');
  }, lostButResolvable);
  ensure((await counts(db, resolved)).receipts === 1, 'Receipt resolution duplicated write');
  checks.push('simulated commit response loss resolves immediately from receipt');

  const unknown = input(scope, 'unknown'); await seed(db, unknown, owner, manager);
  const real = new D1Expenses(db); let uncertain = false;
  const lostResponse: ExpenseRepository = {
    load: input => real.load(input),
    lookup: (input, context) => uncertain ? err('StorageUnavailable') : real.lookup(input, context),
    save: async (change, context) => { const result = await real.save(change, context); if (result.ok) { uncertain = true; return err('StorageUnavailable'); } return result; },
    deliver: (input, receiver) => real.deliver(input, receiver),
  };
  await service(db, owner, async root => {
    const report = await root.execute(submission, unknown);
    ensure(!report.result.ok && report.result.error === 'StorageUnavailable', 'Unknown response was treated as missing');
  }, lostResponse);
  ensure((await stored(db, unknown)).version === 2 && (await counts(db, unknown)).receipts === 1, 'Unknown commit was not durable');
  checks.push('simulated lost commit response retains durable receipt');

  const corrupt = input(scope, 'corrupt'); await seed(db, corrupt, owner, manager);
  await db.prepare("UPDATE expense_lesson_expenses SET value = json_set(value, '$.amount', 0) WHERE id = ?").bind(corrupt.id).run();
  const invalid = await new D1Expenses(db).load(corrupt);
  ensure(!invalid.ok && invalid.error === 'CorruptStorage', 'Invalid stored value was trusted');
  await db.prepare("UPDATE expense_lesson_outbox SET payload = json_set(payload, '$.version', 3), delivered = 0 WHERE request_id = ?").bind(offline.requestId).run();
  let invalidNotifications = 0;
  await service(db, owner, async root => {
    const report = await root.execute(submission, offline);
    ensure(report.result.ok && report.deliveryFailures.length === 1, 'Invalid notification version was accepted');
  }, new D1Expenses(db), async () => { invalidNotifications++; });
  ensure(invalidNotifications === 0 && (await counts(db, offline)).delivered === 0, 'Invalid payload was sent or acknowledged');
  checks.push('stored JSON and notification versions are validated without assertions');
  await seed(db, input(scope, 'http-race', 2), owner, manager, 'submitted');
  return { checks, needsReconnect: true, httpRaceReady: true };
}

export async function raceD1FromHttp(db: D1Database, scope: string, who: string) {
  const { owner, manager } = identity(scope), expense = input(scope, 'http-race', 2);
  ensure(who === 'owner' || who === 'manager', 'Invalid test actor');
  const report = who === 'owner'
    ? await service(db, owner, root => root.execute(withdrawal, request(expense.id, scope + ':http-owner', 2)))
    : await service(db, manager, root => root.execute(approval, request(expense.id, scope + ':http-manager', 2)));
  if (!report.result.ok) return { ok: false, error: report.result.error };
  const next = value(report);
  if (next.kind === 'withdrawn') return { ok: true, kind: next.kind, by: next.withdrawnBy };
  ensure(next.kind === 'approved', 'Unexpected HTTP race state');
  return { ok: true, kind: next.kind, by: next.approvedBy };
}
export async function inspectHttpRace(db: D1Database, scope: string) {
  identity(scope);
  const request = input(scope, 'http-race', 2), expense = await stored(db, request);
  const row = v.parse(v.object({ n: v.number() }), await db.prepare('SELECT COUNT(*) AS n FROM expense_lesson_receipts WHERE expense_id = ?').bind(request.id).first());
  return { version: expense.version, receipts: row.n };
}

export async function recoverD1AfterRestart(db: D1Database, scope: string) {
  const { owner } = identity(scope), original = input(scope, 'unknown');
  const real = new D1Expenses(db); let loads = 0, saves = 0;
  const measured: ExpenseRepository = {
    load: input => { loads++; return real.load(input); },
    lookup: (input, context) => real.lookup(input, context),
    save: (change, context) => { saves++; return real.save(change, context); },
    deliver: (input, receiver) => real.deliver(input, receiver),
  };
  const report = await service(db, owner, root => root.execute(submission, original), measured);
  ensure(report.result.ok && report.result.value.kind === 'replayed' && report.attempt === null, 'Restart did not recover receipt');
  ensure(loads === 0 && saves === 0 && value(report).version === 2, 'Restart reran business write');
  const receipt = await counts(db, original);
  ensure(receipt.receipts === 1 && receipt.outbox === 1 && receipt.delivered === 1, 'Restart lost durable state');
  return { replayed: true, loads, saves, receipt };
}
