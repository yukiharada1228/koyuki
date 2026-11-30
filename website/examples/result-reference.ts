import { ok, err, type Result } from 'koyuki/core';

export function validateAmount(input: unknown): Result<number, 'InvalidAmount'> {
  return typeof input === 'number' && Number.isSafeInteger(input) && input > 0
    ? ok(input)
    : err('InvalidAmount');
}

export function describeAmount(input: unknown) {
  const result = validateAmount(input);
  return result.ok ? `${result.value}円` : `入力エラー: ${result.error}`;
}
