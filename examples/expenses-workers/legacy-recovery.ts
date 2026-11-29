import * as v from 'valibot';
import { ok, err, type Result, type Receipt } from 'koyuki';
import { LegacyExpenseSchema, LegacyEvent, type LegacyExpense, type LegacyOperation } from './legacy.js';
import type { Actor, Request } from './domain.js';
import type { StorageError } from './application.js';
const Row = v.object({ operation: v.string(), fingerprint: v.string(), value: v.string(), events: v.string(), expense_id: v.string(), expected_version: v.number() });
/** Read-only recovery: caller authenticates actor; this boundary checks receipt ownership and the historical role. */
export async function recoverLegacyReceipt(db: D1Database, operation: LegacyOperation, input: Request, actor: Actor): Promise<Result<Receipt<LegacyExpense>, StorageError | 'Forbidden'>> {
  let raw: unknown;
  try {
    raw = await db.prepare('SELECT operation,fingerprint,value,events,expense_id,expected_version FROM receipts WHERE actor=? AND request_id=?').bind(actor.id, input.requestId).first();
  } catch { return err('StorageUnavailable'); }
  if (raw === null) return ok({ kind: 'missing' });
  const row = v.safeParse(Row, raw);
  if (!row.success) return err('CorruptStorage');
  if (row.output.operation !== operation || row.output.fingerprint !== JSON.stringify([input.id, input.expectedVersion, input.reason])) return err('IdempotencyConflict');
  try {
    const value = v.safeParse(LegacyExpenseSchema, JSON.parse(row.output.value));
    const events = v.safeParse(v.array(LegacyEvent), JSON.parse(row.output.events));
    if (!value.success || !events.success || value.output.id !== input.id || row.output.expense_id !== input.id || row.output.expected_version !== input.expectedVersion || value.output.version !== input.expectedVersion + 1) return err('CorruptStorage');
    const expense = value.output;
    const expectedKind = operation === 'expense.submit.v1' ? 'submitted' : operation === 'expense.approve.v1' ? 'approved' : 'returned';
    if (expense.kind !== expectedKind || events.output.length !== 1 || JSON.stringify(events.output[0]?.payload) !== JSON.stringify(expense)) return err('CorruptStorage');
    if (operation === 'expense.submit.v1' ? expense.owner !== actor.id : expense.manager !== actor.id || expense.owner === actor.id) return err('Forbidden');
    // These fields are written by the fixed alpha.7 rules, not supplied by clients.
    if (expense.kind === 'approved' && expense.approvedBy !== actor.id) return err('CorruptStorage');
    if (expense.kind === 'returned' && (expense.returnedBy !== actor.id || expense.reason !== input.reason.trim())) return err('CorruptStorage');
    return ok({ kind: 'found', value: expense });
  } catch { return err('CorruptStorage'); }
}
