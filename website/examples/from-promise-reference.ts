import { fromPromise } from 'koyuki/core';

export function readBudget(read: (id: string) => PromiseLike<number>) {
  return fromPromise(read, (): 'BudgetUnavailable' => 'BudgetUnavailable');
}
