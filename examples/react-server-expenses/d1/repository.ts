import * as v from 'valibot';
import { ok, err, type Result } from 'koyuki/core';
import type { Receipt, Execution } from 'koyuki';
import { parseExpense, type Expense, type Request, type Change } from '../domain.js';
import { expenseEventId, fingerprint, type ExpenseRepository, type Scope, type StorageError, type Notification } from '../ports.js';

const StoredExpense = v.object({ version: v.number(), value: v.string() });
const StoredReceipt = v.object({ fingerprint: v.string(), value: v.string() });
const StoredEvent = v.object({ id: v.string(), payload: v.string() });
function restore(value: string): Result<Expense, 'CorruptStorage'> {
  let raw: unknown;
  try { raw = JSON.parse(value); } catch { return err('CorruptStorage'); }
  const expense = parseExpense(raw);
  return expense.ok ? expense : err('CorruptStorage');
}

/** D1 owns atomic CAS/receipt/outbox writes. No React or Node APIs are required. */
export class D1Expenses implements ExpenseRepository {
  constructor(private readonly db: D1Database) {}
  async load(input: Request): Promise<Result<Expense, StorageError>> {
    let raw: unknown;
    try { raw = await this.db.prepare('SELECT version, value FROM expense_lesson_expenses WHERE id = ?').bind(input.id).first(); }
    catch { return err('StorageUnavailable'); }
    if (raw === null) return err('Missing');
    const row = v.safeParse(StoredExpense, raw);
    if (!row.success) return err('CorruptStorage');
    const expense = restore(row.output.value);
    if (!expense.ok || expense.value.id !== input.id || expense.value.version !== row.output.version) return err('CorruptStorage');
    return expense.value.version === input.expectedVersion ? expense : err('Conflict');
  }
  async lookup(input: Request, scope: Scope): Promise<Result<Receipt<Expense>, StorageError>> {
    let raw: unknown;
    try { raw = await this.db.prepare('SELECT fingerprint, value FROM expense_lesson_receipts WHERE request_id = ?').bind(input.requestId).first(); }
    catch { return err('StorageUnavailable'); }
    if (raw === null) return ok({ kind: 'missing' });
    const row = v.safeParse(StoredReceipt, raw);
    if (!row.success) return err('CorruptStorage');
    if (row.output.fingerprint !== fingerprint(input, scope)) return err('IdempotencyConflict');
    const restored = restore(row.output.value);
    if (!restored.ok || restored.value.id !== input.id || restored.value.version !== input.expectedVersion + 1) return err('CorruptStorage');
    return ok({ kind: 'found', value: restored.value });
  }
  async save(change: Change, scope: Scope): Promise<Result<Execution<Expense>, StorageError>> {
    const { request } = change;
    const checked = parseExpense(change.expense);
    if (!checked.ok || checked.value.id !== request.id || checked.value.version !== request.expectedVersion + 1)
      throw Error('Invalid expense change');
    const expense = checked.value;
    const event: Notification = { id: expenseEventId(request.requestId), expense };
    try {
      await this.db.prepare('INSERT INTO expense_lesson_receipts(request_id, fingerprint, expense_id, expected_version, value, event_id, event_payload) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(request.requestId, fingerprint(request, scope), request.id, request.expectedVersion, JSON.stringify(expense), event.id, JSON.stringify(expense)).run();
      return ok({ kind: 'committed', value: expense });
    } catch (cause) {
      // The database may have committed even if its response was lost. Read the
      // durable receipt; never issue the business write again here.
      const receipt = await this.lookup(request, scope);
      if (!receipt.ok) return receipt;
      if (receipt.value.kind === 'found') return ok({ kind: 'replayed', value: receipt.value.value });
      return err(cause instanceof Error && cause.message.includes('expense_conflict') ? 'Conflict' : 'StorageUnavailable');
    }
  }
  async deliver(input: Request, notify: (event: Notification) => Promise<void>): Promise<readonly unknown[]> {
    try {
      const raw: unknown = await this.db.prepare('SELECT id, payload FROM expense_lesson_outbox WHERE request_id = ? AND delivered = 0').bind(input.requestId).first();
      if (raw === null) return [];
      const row = v.safeParse(StoredEvent, raw);
      if (!row.success || row.output.id !== expenseEventId(input.requestId)) return [Error('CorruptStorage')];
      const expense = restore(row.output.payload);
      if (!expense.ok || expense.value.id !== input.id || expense.value.version !== input.expectedVersion + 1) return [Error('CorruptStorage')];
      await notify({ id: row.output.id, expense: expense.value });
      await this.db.prepare('UPDATE expense_lesson_outbox SET delivered = 1 WHERE request_id = ? AND id = ?').bind(input.requestId, row.output.id).run();
      return [];
    } catch (error) { return [error]; }
  }
}
