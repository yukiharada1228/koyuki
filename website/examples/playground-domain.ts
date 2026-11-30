import { workflow, ok, err } from "koyuki";

type DraftExpense = { readonly kind: "draft"; readonly amount: number };
type SubmittedExpense = { readonly kind: "submitted"; readonly amount: number };

// Change this rule and try a positive or negative amount in the preview.
export const submitExpense = workflow(
  "validate-amount",
  (expense: DraftExpense) => {
    if (!Number.isSafeInteger(expense.amount) || expense.amount <= 0)
      return err("InvalidAmount");
    return ok(expense);
  },
).then("submit", (expense) => {
  const submitted: SubmittedExpense = {
    kind: "submitted",
    amount: expense.amount,
  };
  return ok(submitted);
});
