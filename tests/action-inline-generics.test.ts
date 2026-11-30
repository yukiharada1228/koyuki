import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defineAction, bindMutation, workflow, ok, err, type Workflow, type Result } from 'koyuki';

type Input = Readonly<{ amount: number; blocked: boolean }>;
type Loaded = Readonly<{ amount: number }>;
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
type Assert<T extends true> = T;

function compose<E>(rule: Workflow<Loaded, number, E>, save: (amount: number) => Promise<Result<string, 'Storage'>>) {
  const mutation = bindMutation({ operation: 'save', workflow: rule, save });
  return defineAction({
    loadName: 'load',
    // No return annotation or separate loader variable is needed in this generic factory.
    load: async (input: Input) => input.blocked ? err('Blocked' as const) : ok({ amount: input.amount }),
    mutation,
  });
}
const rule = workflow('validate', (input: Loaded): Result<number, 'InvalidAmount'> => input.amount > 0 ? ok(input.amount) : err('InvalidAmount'));
const typed = compose(rule, async amount => ok(String(amount)));
type InferredInput = Assert<Equal<Parameters<typeof typed.run>[0], Input>>;
type InferredResult = Assert<Equal<Awaited<ReturnType<typeof typed.run>>, Result<string, 'Blocked' | 'InvalidAmount' | 'Storage'>>>;

test('inline action loader in a generic factory retains input and every error without circular inference', async () => {
  let saves = 0;
  const action = compose(rule, async amount => { saves++; return amount > 100 ? err('Storage') : ok(String(amount)); });
  assert.deepEqual(await action.run({ amount: 2, blocked: false }), ok('2'));
  assert.deepEqual(await action.run({ amount: 2, blocked: true }), err('Blocked'));
  assert.deepEqual(await action.run({ amount: -1, blocked: false }), err('InvalidAmount'));
  assert.equal(saves, 1);
  assert.deepEqual(await action.run({ amount: 101, blocked: false }), err('Storage'));
  if (false) {
    // @ts-expect-error declaration input does not widen to a string amount
    typed.run({ amount: '2', blocked: false });
    const protectedMutation = bindMutation({ operation: 'protected', workflow: workflow('proof', (value: { proof: true }) => ok(value)), save: async value => ok(value) });
    // @ts-expect-error a number loader cannot satisfy the mutation's required proof
    defineAction({ loadName: 'wrong', load: async (input: number) => ok(input), mutation: protectedMutation });
  }
});
