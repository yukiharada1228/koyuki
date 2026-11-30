import {
  createSyncTransaction, inTransaction,
  type Result, type SyncTransactionDriver, type TransactionHost,
} from 'koyuki';

export type BudgetUpdate = { readonly amount: number; readonly expectedVersion: number };
export type SavedBudget = { readonly amount: number; readonly version: number };
export type BudgetSave = Result<SavedBudget, 'Conflict' | 'ReceiptUnavailable'>;

/** Construct once per synchronous connection; do not recreate the boundary per write. */
export function createBudgetWriter(
  driver: SyncTransactionDriver,
  save: (update: BudgetUpdate) => BudgetSave,
) {
  const transaction = createSyncTransaction(driver);
  return (update: BudgetUpdate) => transaction.run(() => save(update));
}

export interface BudgetConnection {
  // Save state and receipt on this scoped connection, with a version check.
  save(update: BudgetUpdate): Promise<BudgetSave>;
}

/** The host supplies a transaction-scoped connection and owns commit/rollback. */
export function createAsyncBudgetWriter(host: TransactionHost<BudgetConnection>) {
  return (update: BudgetUpdate) => inTransaction(host, connection => connection.save(update));
}
