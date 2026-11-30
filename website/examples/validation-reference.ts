import { combine, collect, collectEach, foldEach, type Result } from 'koyuki';
import { workflow, ok, err } from 'koyuki/core';
import { validateAmount } from './result-reference.js';

type Input = { readonly amount: unknown; readonly purpose: string };
function validatePurpose(purpose: string): Result<string, 'PurposeRequired'> {
  return purpose.trim() ? ok(purpose.trim()) : err('PurposeRequired');
}

export function validateFirst(input: Input) {
  return combine([validateAmount(input.amount), validatePurpose(input.purpose)]);
}

export function validateFields(input: Input) {
  return collect({ amount: validateAmount(input.amount), purpose: validatePurpose(input.purpose) });
}

export const validateLines = collectEach(validateAmount);

function addAmount(total: number, amount: number): Result<number, 'TotalOverflow'> {
  const next = total + amount;
  return Number.isSafeInteger(next) ? ok(next) : err('TotalOverflow');
}

export const validateAndTotal = workflow('validate-lines', validateLines)
  .then('sum', foldEach(() => 0, addAmount));
