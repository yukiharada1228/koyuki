import { submitExpense } from './playground-domain.js';
const result = submitExpense.run({kind:'draft', amount:1200});
if (result.ok) {
  const kind: 'submitted' = result.value.kind;
  const amount: number = result.value.amount;
  void [kind, amount];
} else {
  const error: string = result.error;
  void error;
}
// @ts-expect-error A numeric amount is required by the actual SDK declaration.
submitExpense.run({kind:'draft', amount:'1200'});
// @ts-expect-error Only a draft is an input to this workflow.
submitExpense.run({kind:'submitted', amount:1200});
// @ts-expect-error A Result must be narrowed before accessing its success value.
result.value;
