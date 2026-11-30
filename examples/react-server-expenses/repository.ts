import { ok, err, type Result, type Execution, type Receipt } from 'koyuki';
import type { Expense, Request, Change } from './domain.js';
import { expenseEventId, fingerprint, type ExpenseRepository, type Scope, type StorageError, type Notification } from './ports.js';
/** Learning adapter: synchronous atomic updates within one JS process, not a durable database. */
export class MemoryExpenses implements ExpenseRepository {
  private readonly expenses = new Map<Request['id'], Expense>();
  private readonly receipts = new Map<string, { fingerprint: string; value: Expense }>();
  private readonly outbox = new Map<string, Notification>();
  readonly counts = { loads: 0, lookups: 0, saves: 0 };
  readonly faults = { beforeCommit: false, afterCommit: false };
  constructor(initial: readonly Expense[]) {
    for (const expense of initial) this.expenses.set(expense.id, structuredClone(expense));
  }
  async load(input: Request): Promise<Result<Expense, 'Missing' | 'Conflict'>> {
    this.counts.loads++;
    const value = this.expenses.get(input.id);
    if (!value) return err('Missing');
    return value.version === input.expectedVersion ? ok(structuredClone(value)) : err('Conflict');
  }
  lookup(input: Request, scope: Scope): Result<Receipt<Expense>, StorageError> {
    this.counts.lookups++;
    const found = this.receipts.get(input.requestId);
    return !found ? ok({ kind: 'missing' })
      : found.fingerprint !== fingerprint(input, scope) ? err('IdempotencyConflict')
      : ok({ kind: 'found', value: structuredClone(found.value) });
  }
  async save(change: Change, scope: Scope): Promise<Result<Execution<Expense>, StorageError>> {
    const { request, expense } = change;
    const receipt = this.lookup(request, scope);
    if (!receipt.ok) return receipt;
    if (receipt.value.kind === 'found') return ok({ kind: 'replayed', value: receipt.value.value });
    const current = this.expenses.get(request.id);
    if (!current) return err('Missing');
    if (current.version !== request.expectedVersion) return err('Conflict');
    if (expense.id !== request.id || expense.version !== current.version + 1) throw new Error('Invalid change');
    // Stage everything before publishing any change. A real adapter uses one DB transaction.
    const value = structuredClone(expense);
    const event = { id: expenseEventId(request.requestId), expense: structuredClone(value) };
    if (this.faults.beforeCommit) return err('StorageUnavailable');
    this.expenses.set(value.id, value);
    this.receipts.set(request.requestId, { fingerprint: fingerprint(request, scope), value: structuredClone(value) });
    this.outbox.set(request.requestId, event);
    this.counts.saves++;
    if (this.faults.afterCommit) return err('StorageUnavailable');
    return ok({ kind: 'committed', value: structuredClone(value) });
  }
  async deliver(input: Request, notify: (event: Notification) => Promise<void>): Promise<readonly unknown[]> {
    const event = this.outbox.get(input.requestId);
    if (!event) return [];
    try { await notify(structuredClone(event)); this.outbox.delete(input.requestId); return []; }
    catch (error) { return [error]; }
  }
}
