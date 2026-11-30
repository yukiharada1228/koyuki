import { workflow, ok, err } from 'koyuki/core';

const positive = workflow('positive', (n: number) =>
  n > 0 ? ok(n) : err('Invalid' as const));
export const double = positive.then('double', n => ok(n * 2));
