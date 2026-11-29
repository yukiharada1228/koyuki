/** @jsx h */
import test from 'node:test';
import assert from 'node:assert/strict';
import { h, Fragment, createApplication, defineOperation, Operation, ok, err, type Result, type ActionReport, type ObservationReport } from './framework/index.js';
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
const numberOperation = defineOperation('selected.number', () => ({
  load: async (input: string): Promise<Result<string, 'ReadNumber'>> => ok(input),
  execute: (input: string): Result<number, 'NotNumber'> => input ? ok(input.length) : err('NotNumber'),
  save: async (value: number) => ok(value),
}));
const textOperation = defineOperation('selected.text', () => ({
  load: async (input: string): Promise<Result<string, 'ReadText'>> => ok(input),
  execute: (input: string): Result<{ text: string }, 'NotText'> => input ? ok({ text: input }) : err('NotText'),
  save: async (value: { text: string }) => ok(value),
}));
const app = createApplication(<Fragment><Operation operation={numberOperation} /><Operation operation={textOperation} /></Fragment>);
type NumberResult = Result<number, 'ReadNumber' | 'NotNumber'>;
type TextResult = Result<{ text: string }, 'ReadText' | 'NotText'>;
test('runtime-selected operations preserve each candidate result/error and detailed report', async () => {
  for (const selectNumber of [true, false]) {
    const selected = selectNumber ? numberOperation : textOperation;
    const result = await app.execute(selected, 'abc');
    const exact: Equal<typeof result, NumberResult | TextResult> = true; void exact;
    assert.deepEqual(result, selectNumber ? ok(3) : ok({ text: 'abc' }));
    const detail = await app.executeDetailed(selected, 'abc');
    const report: Equal<typeof detail, ActionReport<number, 'ReadNumber' | 'NotNumber'> | ActionReport<{ text: string }, 'ReadText' | 'NotText'>> = true; void report;
    assert.deepEqual(detail.result, result);
    const failure = await app.execute(selected, '');
    assert.deepEqual(failure, err(selectNumber ? 'NotNumber' : 'NotText'));
    const captured = await app.executeDetailed(selected, 'abc', { input: (_value, step) => step, result: result => result.ok });
    type Expected = (ActionReport<number, 'ReadNumber' | 'NotNumber'> & ObservationReport<string, boolean>) | (ActionReport<{ text: string }, 'ReadText' | 'NotText'> & ObservationReport<string, boolean>);
    const capture: Equal<typeof captured, Expected> = true; void capture;
    assert(captured.observations.length > 0);
    const controller = new AbortController();
    assert.deepEqual((await app.executeDetailed(selected, 'abc', undefined, { signal: controller.signal })).result, result);
  }
});
test('selected operations require an input valid for every candidate, retaining single-operation unions', async () => {
  const left = defineOperation('selected.left', () => ({ load: async (input: { left: string }) => ok(input.left), execute: (text: string) => ok(text), save: async (text: string) => ok(text) }));
  const right = defineOperation('selected.right', () => ({ load: async (input: { right: number }) => ok(input.right), execute: (value: number) => ok(value), save: async (value: number) => ok(value) }));
  const alternative = defineOperation('selected.alternative', () => ({ load: async (input: string | number) => ok(String(input)), execute: (text: string) => ok(text), save: async (text: string) => ok(text) }));
  const application = createApplication(<Fragment><Operation operation={left} /><Operation operation={right} /><Operation operation={alternative} /></Fragment>);
  for (const chooseLeft of [true, false]) {
    const selected = chooseLeft ? left : right;
    assert.deepEqual(await application.execute(selected, { left: 'ok', right: 2 }), chooseLeft ? ok('ok') : ok(2));
    if (false) {
      // @ts-expect-error The left-only input is unsafe if right is selected.
      void application.execute(selected, { left: 'unsafe' });
      // @ts-expect-error Detailed calls retain the same intersection of requirements.
      void application.executeDetailed(selected, { right: 2 });
      // @ts-expect-error Capture must not weaken the input requirement.
      void application.executeDetailed(selected, { left: 'unsafe' }, { input: value => value, result: value => value });
    }
  }
  assert.deepEqual(await application.execute(alternative, 'a'), ok('a'));
  assert.deepEqual(await application.execute(alternative, 1), ok('1'));
});
