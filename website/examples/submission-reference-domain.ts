import { workflow, ok, err, type Result } from 'koyuki/core';
import type { submit } from './react-server-domain.js';

export type Loaded = Parameters<typeof submit.run>[0];
export type Change = Extract<ReturnType<typeof submit.run>, { ok: true }>['value'];
export type Saved = Change & { readonly version: number };

export const checkBudget = workflow('check-budget',
  ({ budget, ...change }: Change & { readonly budget: number }): Result<Change, 'BudgetExceeded'> =>
    change.amount <= budget ? ok(change) : err('BudgetExceeded'));
