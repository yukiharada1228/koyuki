import { observeOperation, process, workflow, ok, err, type Result } from 'koyuki';

// In a business Hook, use the actual operation declaration in place of this name.
export const approval = { name: 'expense.approve.v1' };
export function observeApproval(save: (amount: number) => Promise<Result<number, 'StorageUnavailable'>>) {
  const command = process<number>()
    .through(workflow('validate-amount', (amount: number): Result<number, 'InvalidAmount'> => amount > 0 ? ok(amount) : err('InvalidAmount')));
  return observeOperation(approval, command.effect('save-expense', save));
}
