import * as v from 'valibot';
import { ExpenseSchema } from '../domain.js';
import { LegacyExpenseSchema } from '../legacy.js';
const Row = v.strictObject({ id: v.string(), version: v.pipe(v.number(), v.safeInteger(), v.minValue(1)), value: v.string() });
const State = v.object({ model: v.picklist([7, 8]), writes: v.picklist([0, 1]) });
export interface UpgradeEntry { readonly id: string; readonly version: number; readonly value: string; readonly next: string }
export interface UpgradePlan { readonly model: 7 | 8; readonly entries: readonly UpgradeEntry[] }
const fence = `CREATE TRIGGER IF NOT EXISTS expense_upgrade_write_gate BEFORE INSERT ON receipts BEGIN
 SELECT CASE WHEN coalesce((SELECT writes FROM expense_upgrade WHERE id=1),0) != 1 THEN RAISE(ABORT,'expense_writes_stopped') END;
 SELECT CASE WHEN (SELECT model FROM expense_upgrade WHERE id=1)=8 AND NEW.operation NOT IN ('expense.submit.v2','expense.approve.v2','expense.return.v2','expense.finance-approve.v1') THEN RAISE(ABORT,'legacy_expense_write_rejected') END;
END`;
/** Maintenance only, never called by a business request. Run after ingress is stopped and requests drained. */
export async function stopExpenseWrites(db: D1Database): Promise<void> {
  // Refuse a wrong/empty database before installing any maintenance schema.
  await db.prepare('SELECT id,version,value FROM expenses LIMIT 0').all();
  await db.prepare('SELECT actor,request_id,operation,fingerprint,value,events FROM receipts LIMIT 0').all();
  await db.prepare('SELECT id,type,payload,delivered FROM outbox LIMIT 0').all();
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS expense_upgrade(id INTEGER PRIMARY KEY CHECK(id=1),model INTEGER NOT NULL CHECK(model IN (7,8)),writes INTEGER NOT NULL CHECK(writes IN (0,1)))'),
    db.prepare('INSERT INTO expense_upgrade VALUES(1,7,0) ON CONFLICT(id) DO UPDATE SET writes=0'),
    db.prepare('CREATE TABLE IF NOT EXISTS expense_upgrade_assertion(ok INTEGER CHECK(ok=1))'),
    db.prepare(fence),
  ]);
}
async function state(db: D1Database) { return v.parse(State, await db.prepare('SELECT model,writes FROM expense_upgrade WHERE id=1').first()); }
export async function planExpenseUpgrade(db: D1Database): Promise<UpgradePlan> {
  const current = await state(db);
  if (current.writes !== 0) throw new Error('ExpenseWritesMustBeStopped');
  const rows = await db.prepare('SELECT id,version,value FROM expenses ORDER BY id').all();
  const entries = rows.results.map(raw => {
    const row = v.parse(Row, raw);
    const parsed: unknown = JSON.parse(row.value);
    if (current.model === 8) {
      const next = v.parse(ExpenseSchema, parsed);
      if (next.id !== row.id || next.version !== row.version) throw new Error('ExpenseColumnMismatch');
      return { ...row, next: row.value };
    }
    const old = v.parse(LegacyExpenseSchema, parsed);
    if (old.id !== row.id || old.version !== row.version) throw new Error('ExpenseColumnMismatch');
    const next = v.parse(ExpenseSchema, old.kind === 'submitted' ? { ...old, route: { kind: 'manager-only' } }
      : old.kind === 'approved' ? { ...old, approval: { kind: 'manager-only' } } : old);
    // Unchanged variants keep their original bytes, including property order.
    return { ...row, next: old.kind === 'submitted' || old.kind === 'approved' ? JSON.stringify(next) : row.value };
  });
  return { model: current.model, entries };
}
const snapshotGuard = `INSERT INTO expense_upgrade_assertion(ok) SELECT CASE WHEN
 (SELECT model FROM expense_upgrade WHERE id=1)=7 AND (SELECT writes FROM expense_upgrade WHERE id=1)=0
 AND (SELECT count(*) FROM expenses)=json_array_length(?)
 AND NOT EXISTS(SELECT 1 FROM json_each(?) p LEFT JOIN expenses e ON e.id=json_extract(p.value,'$.id') WHERE e.id IS NULL OR e.version IS NOT json_extract(p.value,'$.version') OR e.value IS NOT json_extract(p.value,'$.value'))
 AND NOT EXISTS(SELECT 1 FROM outbox WHERE delivered=0)
 THEN 1 ELSE 0 END`;
function formatGate(event: 'INSERT' | 'UPDATE') {
  return `CREATE TRIGGER expense_upgrade_format_${event.toLowerCase()} BEFORE ${event} ON expenses BEGIN
 SELECT CASE WHEN json_extract(NEW.value,'$.id') IS NOT NEW.id OR json_extract(NEW.value,'$.version') IS NOT NEW.version
 OR coalesce(json_extract(NEW.value,'$.kind'),'') NOT IN ('draft','submitted','approved','returned','manager-approved')
 OR (json_extract(NEW.value,'$.kind')='submitted' AND coalesce(json_extract(NEW.value,'$.route.kind'),'') NOT IN ('manager-only','manager-and-finance'))
 OR (json_extract(NEW.value,'$.kind')='approved' AND coalesce(json_extract(NEW.value,'$.approval.kind'),'') NOT IN ('manager-only','manager-and-finance'))
 THEN RAISE(ABORT,'legacy_expense_format_rejected') END;
 END`;
}
export async function applyExpenseUpgrade(db: D1Database, expected: UpgradePlan): Promise<'applied' | 'already-applied'> {
  // Revalidate the entire current database, including on retry after a lost ACK.
  const fresh = await planExpenseUpgrade(db);
  if (fresh.model === 8) return 'already-applied';
  if (expected.model !== 7 || JSON.stringify(fresh) !== JSON.stringify(expected)) throw new Error('ExpenseUpgradePlanChanged');
  const snapshot = JSON.stringify(fresh.entries);
  await db.batch([
    db.prepare('DELETE FROM expense_upgrade_assertion'),
    db.prepare(snapshotGuard).bind(snapshot, snapshot),
    db.prepare(`UPDATE expenses SET value=(SELECT json_extract(p.value,'$.next') FROM json_each(?) p WHERE json_extract(p.value,'$.id')=expenses.id)`).bind(snapshot),
    db.prepare(formatGate('INSERT')), db.prepare(formatGate('UPDATE')),
    db.prepare('UPDATE expense_upgrade SET model=8 WHERE id=1'),
    db.prepare('DELETE FROM expense_upgrade_assertion'),
  ]);
  return 'applied';
}
export async function resumeExpenseWrites(db: D1Database): Promise<void> {
  const checked = await planExpenseUpgrade(db);
  if (checked.model !== 8) throw new Error('ExpenseUpgradeRequired');
  await db.prepare('UPDATE expense_upgrade SET writes=1 WHERE id=1 AND model=8 AND writes=0').run();
}
/** Rollback control for a restored pre-upgrade backup only. Never downgrades model 8. */
export async function resumeLegacyWrites(db: D1Database): Promise<void> {
  const checked = await planExpenseUpgrade(db);
  if (checked.model !== 7) throw new Error('RestorePreUpgradeBackupRequired');
  const snapshot = JSON.stringify(checked.entries);
  await db.batch([
    db.prepare('DELETE FROM expense_upgrade_assertion'),
    db.prepare(snapshotGuard).bind(snapshot, snapshot),
    db.prepare(`INSERT INTO expense_upgrade_assertion(ok) SELECT CASE WHEN
      NOT EXISTS(SELECT 1 FROM receipts WHERE operation NOT IN ('expense.submit.v1','expense.approve.v1','expense.return.v1'))
      AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name IN ('expense_upgrade_format_insert','expense_upgrade_format_update'))
      THEN 1 ELSE 0 END`),
    db.prepare('UPDATE expense_upgrade SET writes=1 WHERE id=1 AND model=7'),
    db.prepare('DELETE FROM expense_upgrade_assertion'),
  ]);
}
