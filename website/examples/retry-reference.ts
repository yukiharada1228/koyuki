import { retryEffect, type Result } from 'koyuki';

export type BudgetReader = () => Promise<Result<number, 'BudgetUnavailable' | 'Forbidden'>>;

/** Read-only adapter: repeating this read must have no business write effects. */
export function retryBudgetRead(read: BudgetReader) {
  return retryEffect((_input: void) => read(), {
    maxAttempts: 3,
    decide: error => error === 'BudgetUnavailable'
      ? { kind: 'retry', safety: 'idempotent', delayMs: 10 }
      : { kind: 'stop' },
  });
}
