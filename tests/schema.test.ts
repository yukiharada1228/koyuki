import test from 'node:test';
import assert from 'node:assert/strict';
import * as v from 'valibot';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { schemaParser, ok } from '../packages/koyuki/src/index.js';
const Id = v.pipe(v.string(), v.trim(), v.nonEmpty(), v.brand('BookingId'));
const parse = schemaParser(v.object({ id: Id }));
test('Standard Schema preserves transformations, brands and issue paths', async () => {
  const result = await parse({ id: ' one ', extra: true });
  assert.deepEqual(result, ok({ id: 'one' }));
  if (result.ok) {
    const id: v.InferOutput<typeof Id> = result.value.id;
    assert.equal(id, 'one');
    // @ts-expect-error Validated output cannot be fabricated from a raw string.
    const invalid: typeof id = 'one';
    void invalid;
  }
  const failure = await parse({ id: ' ' });
  assert(!failure.ok);
  assert.equal(failure.error.kind, 'SchemaValidationFailed');
  assert(failure.error.issues[0]?.path?.length);
});
test('vendor-neutral async schemas preserve undefined success and do not swallow defects', async () => {
  const asyncSchema: StandardSchemaV1<unknown, undefined> = {
    '~standard': { version: 1, vendor: 'contract', validate: async () => ({ value: undefined }) },
  };
  assert.deepEqual(await schemaParser(asyncSchema)(null), ok(undefined));
  const defect = new Error('broken-validator');
  for (const validate of [() => { throw defect; }, async () => { throw defect; }]) {
    const schema: StandardSchemaV1 = { '~standard': { version: 1, vendor: 'contract', validate } };
    await assert.rejects(schemaParser(schema)(null), error => error === defect);
  }
});
