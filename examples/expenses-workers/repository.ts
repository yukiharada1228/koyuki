import * as v from 'valibot';
import { ok, err, type Result, type Receipt, type Execution } from 'koyuki';
import type { EventEnvelope } from 'koyuki/experimental';
import { ExpenseSchema, type Expense, type Request, type Actor, type Change, type Loaded } from './domain.js';
import type { ExpenseRepository, StorageError } from './application.js';
const rowSchema = v.object({ version: v.number(), value: v.string() });
const receiptSchema = v.object({ operation: v.string(), fingerprint: v.string(), value: v.string() });
function fingerprint(request: Request) { return JSON.stringify([request.id, request.expectedVersion, request.reason]); }
function restore(raw: string): Expense | null {
  try { const result = v.safeParse(ExpenseSchema, JSON.parse(raw)); return result.success ? result.output : null; }
  catch { return null; }
}
export class D1Expenses implements ExpenseRepository {
  constructor(private readonly db: D1Database) {}
  async load(request: Request, actor: Actor): Promise<Result<Loaded, StorageError>> {
    const raw: unknown = await this.db.prepare('SELECT version, value FROM expenses WHERE id = ?').bind(request.id).first();
    if (raw === null) return err('Missing');
    const row = v.safeParse(rowSchema, raw); if (!row.success) return err('CorruptStorage');
    const expense = restore(row.output.value);
    if (!expense || expense.id !== request.id || expense.version !== row.output.version) return err('CorruptStorage');
    if (expense.version !== request.expectedVersion) return err('Conflict');
    return ok({ expense, actor, request });
  }
  async lookup(operation: string, request: Request, actor: Actor): Promise<Result<Receipt<Expense>, StorageError>> {
    let raw: unknown;
    try { raw = await this.db.prepare('SELECT operation, fingerprint, value FROM receipts WHERE actor = ? AND request_id = ?').bind(actor.id, request.requestId).first(); }
    catch (cause) {
      // Unavailable is not missing: the caller must retain the same requestId.
      console.error('Receipt lookup unavailable', cause); return err('StorageUnavailable');
    }
    if (raw === null) return ok({ kind: 'missing' });
    const row = v.safeParse(receiptSchema, raw); if (!row.success) return err('CorruptStorage');
    if (row.output.operation !== operation || row.output.fingerprint !== fingerprint(request)) return err('IdempotencyConflict');
    const expense = restore(row.output.value); return expense ? ok({ kind: 'found', value: expense }) : err('CorruptStorage');
  }
  async save(operation: string, change: Change, request: Request, actor: Actor, events: readonly EventEnvelope[]): Promise<Result<Execution<Expense>, StorageError>> {
    try {
      await this.db.prepare('INSERT INTO receipts(actor, request_id, operation, fingerprint, expense_id, expected_version, value, events) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(actor.id, request.requestId, operation, fingerprint(request), request.id, change.expectedVersion, JSON.stringify(change.next), JSON.stringify(events)).run();
      return ok({ kind: 'committed', value: change.next });
    } catch (cause) {
      // A failed response can follow a successful commit. Resolve the durable
      // receipt before returning an error; never repeat the write here.
      const receipt = await this.lookup(operation, request, actor);
      if (!receipt.ok) return receipt;
      if (receipt.value.kind === 'found') return ok({ kind: 'replayed', value: receipt.value.value });
      if (cause instanceof Error && cause.message.includes('expense_conflict')) return err('Conflict');
      // Deliberate storage error boundary. Other programming defects outside
      // this D1 write are not turned into business failures.
      console.error('Expense commit unavailable', cause);
      return err('StorageUnavailable');
    }
  }
}
