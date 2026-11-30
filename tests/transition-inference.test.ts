import test from 'node:test';
import assert from 'node:assert/strict';
import { defineTransition, defineUseCase, collectEach, withInput, transition, step, ok, err, type Result } from '../packages/koyuki/src/index.js';
import { validateLine, priceLines, type Line, type LineError, type Quote } from './examples/order-lines.js';
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
type Assert<T extends true> = T;
const quote = (amount: number): Result<number, 'Declined'> => amount > 0 ? ok(amount * 2) : err('Declined');

test('an inline validation combinator preserves the original input when connected to a typed evolution', () => {
  const finish = (pair: Readonly<{ input: number; value: number }>) => {
    const amount: number = pair.input, price: number = pair.value;
    if (false) {
      // @ts-expect-error inference must not turn the preserved input into any
      pair.input.missing;
    }
    return ok(amount + price);
  };
  const flow = transition(defineTransition({ validate: withInput(quote), evolve: finish }));
  type ExactInput = Assert<Equal<Parameters<typeof flow.run>[0], number>>;
  type Exact = Assert<Equal<ReturnType<typeof flow.run>, Result<number, 'Declined'>>>;
  assert.deepEqual(flow.run(2), ok(6)); assert.deepEqual(flow.run(0), err('Declined'));
});

test('inline collection validation remains typed when nested inside a complete use case', async () => {
  let writes = 0;
  const command = defineUseCase({ operation: 'lines.inline', load: async (input: readonly Line[]) => ok(input),
    transition: defineTransition({ validate: collectEach(validateLine), evolve: priceLines }),
    save: async (result: Quote): Promise<Result<number, 'StorageUnavailable'>> => { writes++; return ok(result.totalYen); },
  });
  type ExactInput = Assert<Equal<Parameters<typeof command.run>[0], readonly Line[]>>;
  type ExactResult = Assert<Equal<Awaited<ReturnType<typeof command.run>>, Result<number, readonly { readonly index: number; readonly error: LineError }[] | { kind: 'EmptyOrder' } | { kind: 'OrderTotalOverflow' } | 'StorageUnavailable'>>>;
  assert.deepEqual(await command.run([{ sku: 'x', quantity: 2, unitPriceYen: 3 }]), ok(6));
  assert.deepEqual(await command.run([{ sku: '', quantity: 2, unitPriceYen: 3 }]), err([{ index: 0, error: { kind: 'InvalidSku' } }]));
  assert.equal(writes, 1);
});

function invalidDefinitions() {
  // @ts-expect-error object constraint still requires an actual synchronous Result rule or Step
  defineTransition({ validate: {}, evolve: (_n: number) => ok(1) });
  // @ts-expect-error arbitrary functions cannot masquerade as Result rules
  defineTransition({ validate: (n: number) => n, evolve: (_n: number) => ok(1) });
  // @ts-expect-error nested async validation remains an IO boundary
  defineTransition({ validate: async (n: number) => ok(n), evolve: (_n: number) => ok(1) });
  // @ts-expect-error named validation cannot contain a non-Result rule
  defineTransition({ validate: { name: 'bad', rule: (n: number) => n }, evolve: (_n: number) => ok(1) });
  // @ts-expect-error validation's actual output cannot be erased to fit evolution
  defineTransition({ validate: collectEach(validateLine), evolve: (n: number) => ok(n) });
  const input = defineTransition({ validate: step('quote', withInput(quote)), evolve: pair => ok(pair.value) });
  const exact: Result<number, 'Declined'> = transition(input).run(2); void exact;
}
void invalidDefinitions;
test('named generic requirements preserve multiple dependent inputs and every failure type', () => {
  type Quoted = Readonly<{ input: number; value: number }>;
  const validate = (amount: number) => ok(amount);
  const quoted = withInput(quote);
  const fee = withInput((value: Quoted): Result<number, 'TooLarge'> => value.value > 10 ? err('TooLarge') : ok(1));
  let evolutions = 0;
  const flow = transition(defineTransition({ validate, require: [quoted, fee], evolve: value => {
    const original: number = value.input.input;
    const price: number = value.input.value;
    const charge: number = value.value;
    evolutions++; return ok(original + price + charge);
  } }));
  type ExactInput = Assert<Equal<Parameters<typeof flow.run>[0], number>>;
  type ExactResult = Assert<Equal<ReturnType<typeof flow.run>, Result<number, 'Declined' | 'TooLarge'>>>;
  assert.deepEqual(flow.run(2), ok(7));
  assert.deepEqual(flow.run(0), err('Declined'));
  assert.deepEqual(flow.run(6), err('TooLarge'));
  assert.equal(evolutions, 1);
});


test('withInput preserves a generic domain function across distinct invocations', () => {
  const preserve = withInput(<T>(value: T) => ok(value));
  const number = preserve(2);
  const text = preserve('approved');
  const object = preserve({ amount: 3 });
  type NumberResult = Assert<Equal<typeof number, Result<Readonly<{ input: number; value: number }>, never>>>;
  type TextResult = Assert<Equal<typeof text, Result<Readonly<{ input: string; value: string }>, never>>>;
  type ObjectResult = Assert<Equal<typeof object, Result<Readonly<{ input: { amount: number }; value: { amount: number } }>, never>>>;
  assert.deepEqual(number, ok({ input: 2, value: 2 }));
  assert.deepEqual(text, ok({ input: 'approved', value: 'approved' }));
  assert.deepEqual(object, ok({ input: { amount: 3 }, value: { amount: 3 } }));
});

test('withInput keeps the generic identity in an independently generic caller', () => {
  const preserve = withInput(<T>(value: T) => ok(value));
  function forward<T>(value: T) {
    const result = preserve(value);
    if (result.ok) {
      const before: T = result.value.input;
      const after: T = result.value.value;
      void before; void after;
    }
    return result;
  }
  const input = { amount: 3 }, result = forward(input);
  assert(result.ok); assert.equal(result.value.input, input); assert.equal(result.value.value, input);
});
test('withInput keeps non-identity generic output structure', () => {
  const wrap = withInput(<T>(value: T) => ok({ item: value }));
  const number = wrap(2), text = wrap('approved');
  type NumberResult = Assert<Equal<typeof number, Result<Readonly<{ input: number; value: { item: number } }>, never>>>;
  type TextResult = Assert<Equal<typeof text, Result<Readonly<{ input: string; value: { item: string } }>, never>>>;
  assert.deepEqual(number, ok({ input: 2, value: { item: 2 } }));
  assert.deepEqual(text, ok({ input: 'approved', value: { item: 'approved' } }));
});

test('withInput retains extra fields through a constrained generic domain function', () => {
  const preserve = withInput(<T extends { amount: number }>(value: T) => ok(value));
  const input = { amount: 3, currency: 'JPY' as const };
  const result = preserve(input);
  type Exact = Assert<Equal<typeof result, Result<Readonly<{ input: typeof input; value: typeof input }>, never>>>;
  assert(result.ok); assert.equal(result.value.input, input); assert.equal(result.value.value, input);
  assert.equal(result.value.value.currency, 'JPY');
});
