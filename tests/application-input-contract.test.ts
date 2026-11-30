import test from 'node:test';
import assert from 'node:assert/strict';
import { defineTransition, transition, step, ok } from '../packages/koyuki/src/index.js';

test('dynamic validation functions and named steps require an input accepted by all candidates', () => {
  const left = (input: { left: number }) => ok(input.left);
  const right = (input: { right: string }) => ok(input.right.length);
  for (const validate of [left, right, step('left', left), step('right', right)]) {
    const rule = transition(defineTransition({ validate, evolve: (n: number) => ok(n + 1) }));
    assert.deepEqual(rule.run({ left: 4, right: 'four' }), ok(5));
    if (false) {
      // @ts-expect-error either validation input may be required
      rule.run({ left: 4 });
      // @ts-expect-error either validation input may be required
      rule.run({ right: 'four' });
    }
  }
});

test('a single validator with union input keeps its accepted union', () => {
  const rule = transition(defineTransition({ validate: (input: number | string) => ok(typeof input === 'number' ? input : input.length), evolve: (n: number) => ok(n + 1) }));
  assert.deepEqual(rule.run(4), ok(5)); assert.deepEqual(rule.run('four'), ok(5));
});

test('callable validators use their call signature even when they carry rule metadata', () => {
  const validate = Object.assign((input: number) => ok(input), { rule: (_metadata: string) => ok(999) });
  const rule = transition(defineTransition({ validate, evolve: (n: number) => ok(n + 1) }));
  assert.deepEqual(rule.run(4), ok(5));
  if (false) {
    // @ts-expect-error metadata is not the validator actually invoked by the runtime
    rule.run('metadata');
  }
});
