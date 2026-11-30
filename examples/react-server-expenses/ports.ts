import type { Result, Receipt, Execution } from 'koyuki';
import type { Actor, Request, Expense, Change } from './domain.js';

export type StorageError = 'Missing' | 'Conflict' | 'IdempotencyConflict' | 'StorageUnavailable' | 'CorruptStorage';
export type Scope = Readonly<{ operation: string; actor: Actor; approvalLimit: number }>;
export type Notification = Readonly<{ id: string; expense: Expense }>;
export interface ExpenseRepository {
  load(input: Request): Promise<Result<Expense, StorageError>>;
  lookup(input: Request, scope: Scope): Result<Receipt<Expense>, StorageError> | Promise<Result<Receipt<Expense>, StorageError>>;
  save(change: Change, scope: Scope): Promise<Result<Execution<Expense>, StorageError>>;
  /** Expected transport/ack failures are returned without undoing the committed result.
   * Unexpected adapter defects may reject; callers retain the original request ID
   * and recover the saved response through its receipt instead of writing again.
   */
  deliver(input: Request, notify: (event: Notification) => Promise<void>): Promise<readonly unknown[]>;
}
/** Persisted receipt identity, shared by adapters; does not depend on React. */
export function fingerprint(input: Request, scope: Scope) {
  return JSON.stringify([scope.operation, scope.actor.id, scope.actor.role, scope.approvalLimit, input.id, input.expectedVersion]);
}

/** Stable receiver deduplication key; keep the persisted v1 spelling across restarts. */
export function expenseEventId(requestId: Request['requestId']) {
  return requestId + ':expense.changed.v1';
}
