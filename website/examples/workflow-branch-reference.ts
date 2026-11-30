import { workflow, ok, err, type Result } from 'koyuki/core';

type Draft = { readonly kind: 'draft'; readonly amount: number };
type Submitted = { readonly kind: 'submitted'; readonly amount: number };
type Expense = Draft | Submitted;

export const submitOnce = workflow('current-state', (expense: Expense) => ok(expense))
  .branch('submission-state', (expense): expense is Draft => expense.kind === 'draft', {
    yes: workflow('submit', (expense: Draft) =>
      ok({ kind: 'submitted', amount: expense.amount } satisfies Submitted)),
    no: workflow('already-submitted', (_expense: Submitted): Result<never, 'AlreadySubmitted'> =>
      err('AlreadySubmitted')),
  });
