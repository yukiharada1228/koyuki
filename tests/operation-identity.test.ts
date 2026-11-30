import test from 'node:test';
import assert from 'node:assert/strict';
import { business, defineTransition, defineUseCaseGroup, ok, type Execution, type Receipt, type Result, type ReplayInputError } from '../packages/koyuki/src/index.js';

type Name = 'first' | 'second';
const rule = (value: number) => ok(value + 1);
const transition = defineTransition({ validate: rule, evolve: (value: number) => ok(value) });
function policies() {
  const calls = { load: 0, save: 0, lookup: 0 };
  return {
    calls,
    load: async (input: number) => { calls.load++; return ok(input); },
    save: async (value: number): Promise<Result<Execution<number>, never>> => {
      calls.save++; return ok({ kind: 'committed', value });
    },
    replay: {
      lookup: (): Result<Receipt<number>, never> => { calls.lookup++; return ok({ kind: 'missing' }); },
      resolveAfter: () => false,
    },
  };
}

test('duplicate persistent IDs fail in business and group declarations before load, save or receipt lookup', () => {
  const policy = policies(), operation = (_name: Name) => 'shared.v1';
  assert.throws(() => business({ ...policy, name: 'duplicate', operation, operations: { first: [rule], second: [rule] } }), /DuplicateOperationId/);
  const group = defineUseCaseGroup({ ...policy, operation });
  group.on('first', { load: policy.load, transition });
  assert.throws(() => group.on('second', { load: policy.load, transition }), /DuplicateOperationId/);
  assert.deepEqual(policy.calls, { load: 0, save: 0, lookup: 0 });
});

test('blank or padded persistent IDs fail before any business IO', () => {
  for (const id of ['', ' ', '\t', ' padded', 'padded ']) {
    const policy = policies(), operation = (_name: Name) => id;
    assert.throws(() => business({ ...policy, name: 'invalid', operation, operations: { first: [rule] } }), /InvalidOperationId/);
    const group = defineUseCaseGroup({ ...policy, operation });
    assert.throws(() => group.on('first', { load: policy.load, transition }), /InvalidOperationId/);
    assert.deepEqual(policy.calls, { load: 0, save: 0, lookup: 0 });
  }
});

test('valid operation IDs are resolved once per name and keep input and result inference', async () => {
  const policy = policies(), names: Name[] = [];
  const group = defineUseCaseGroup({ ...policy, operation: (name: Name) => { names.push(name); return `valid.${name}.v1`; } });
  const first = group.on('first', { load: policy.load, transition });
  const same = group.on('first', { load: policy.load, transition });
  const second = group.on('second', { load: policy.load, transition });
  assert.deepEqual(policy.calls, { load: 0, save: 0, lookup: 0 });
  assert.deepEqual(names, ['first', 'second']);
  const result: Result<Execution<number>, ReplayInputError> = await first.run(1);
  assert.deepEqual(result, ok({ kind: 'committed', value: 2 }));
  assert((await same.run(2)).ok); assert((await second.run(3)).ok);
  assert.deepEqual(policy.calls, { load: 3, save: 3, lookup: 3 });
  assert.deepEqual(names, ['first', 'second']);
  if (false) {
    // @ts-expect-error Resolving a stable ID must not widen the operation input.
    await first.run('1');
  }
});
