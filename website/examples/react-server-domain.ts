import { workflow, ok, err } from 'koyuki/core';

type Input = { readonly amount: number };
type Submitted = { readonly kind: 'submitted'; readonly amount: number; readonly actor: string };
export const submit = workflow('validate-amount', (input: Input & { readonly actor: string }) =>
  Number.isSafeInteger(input.amount) && input.amount > 0
    ? ok(input)
    : err('InvalidAmount' as const),
).then('submit', input => ok({
  kind: 'submitted', amount: input.amount, actor: input.actor,
} satisfies Submitted));
