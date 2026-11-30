import { ok, err, TransactionFailure, type TransactionHost, type SyncTransactionDriver } from 'koyuki';
import { createBudgetWriter, createAsyncBudgetWriter, type BudgetConnection, type BudgetUpdate, type BudgetSave, type SavedBudget } from './transaction-reference.js';

/** Contract fixture only; this does not simulate a real database's durability. */
function fixture(options: { receiptFailure?: boolean; commitFailure?: boolean } = {}) {
  let committed: SavedBudget = { amount: 1000, version: 1 }, staged = committed;
  const events: string[] = [], defect = new Error('Lost commit response');
  const driver = {
    begin: () => { events.push('begin'); staged = committed; },
    commit: () => { committed = staged; events.push('commit'); if (options.commitFailure) throw defect; },
    rollback: () => { staged = committed; events.push('rollback'); },
  } satisfies SyncTransactionDriver;
  const { begin, commit, rollback } = driver;
  const save = (update: BudgetUpdate): BudgetSave => {
    events.push('save');
    if (update.expectedVersion !== staged.version) return err('Conflict');
    staged = { amount: update.amount, version: staged.version + 1 };
    return options.receiptFailure ? err('ReceiptUnavailable') : ok(staged);
  };
  const sync = createBudgetWriter({ begin, commit, rollback }, save);
  const host: TransactionHost<BudgetConnection> = {
    async transaction(work) {
      begin();
      try {
        const value = await work({ save: async update => save(update) });
        commit(); return value;
      } catch (cause) { rollback(); throw cause; }
    },
  };
  return { sync, async: createAsyncBudgetWriter(host), events, defect, current: () => committed };
}

export async function verifyTransactionReference() {
  for (const mode of ['sync', 'async'] satisfies readonly ('sync' | 'async')[]) {
    const success = fixture();
    const saved = await success[mode]({ amount: 2000, expectedVersion: 1 });
    if (!saved.ok || saved.value.version !== 2 || success.current().amount !== 2000 ||
      success.events.join(',') !== 'begin,save,commit') throw Error('Transaction example did not commit once');
    const conflict = await success[mode]({ amount: 3000, expectedVersion: 1 });
    if (conflict.ok || conflict.error !== 'Conflict' || success.current().amount !== 2000 ||
      success.events.slice(-3).join(',') !== 'begin,save,rollback') throw Error('Transaction conflict did not rollback');

    const receiptFailure = fixture({ receiptFailure: true });
    const failed = await receiptFailure[mode]({ amount: 2000, expectedVersion: 1 });
    if (failed.ok || failed.error !== 'ReceiptUnavailable' || receiptFailure.current().amount !== 1000 ||
      receiptFailure.events.join(',') !== 'begin,save,rollback') throw Error('State survived receipt failure');

    const unknown = fixture({ commitFailure: true });
    let rejected = false;
    try { await unknown[mode]({ amount: 2000, expectedVersion: 1 }); }
    catch (cause) {
      rejected = true;
      if (mode === 'sync'
        ? !(cause instanceof TransactionFailure) || cause.phase !== 'commit' || cause.outcome !== 'unknown' || cause.cause !== unknown.defect
        : cause !== unknown.defect) throw Error('Commit uncertainty was reclassified');
    }
    if (!rejected || unknown.current().amount !== 2000 || unknown.events.join(',') !== 'begin,save,commit,rollback')
      throw Error('Commit-response failure was hidden or retried');
    if (mode === 'sync') {
      try { unknown.sync({ amount: 3000, expectedVersion: 2 }); throw Error('Unusable connection was reused'); }
      catch (cause) { if (!(cause instanceof TransactionFailure) || cause.phase !== 'unusable') throw cause; }
      if (unknown.events.length !== 4) throw Error('Unusable boundary started I/O');
    }
  }
}
