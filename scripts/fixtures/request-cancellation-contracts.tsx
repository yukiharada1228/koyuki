/** @jsx h */
import { ok, err, type Result, type StepObservation } from 'koyuki';
import { h, createApplication, defineOperation, Operation, type OperationExecutionOptions } from 'koyuki/experimental';
let acquisitions = 0, releases = 0;
const scopeCountMatches = (expected: number) => acquisitions === expected && releases === expected;
export const operation = defineOperation('public-control-probe.v1', () => ({
  load: async (input: { amount: number }) => ok(input.amount),
  execute: (amount: number): Result<{ total: number }, 'Negative'> => amount < 0 ? err('Negative') : ok({ total: amount + 1 }),
  save: async (value: { total: number }): Promise<Result<{ total: number }, 'Offline'>> => ok(value),
}));
export const app = createApplication(<Operation operation={operation} />, { scope: { acquire: async () => { acquisitions++; return () => { releases++; }; } } });
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
export function inferred(signal: AbortSignal) {
  const simple = app.execute(operation, { amount: 1 }, { signal });
  const detail = app.executeDetailed(operation, { amount: 1 }, undefined, { signal });
  const captured = app.executeDetailed(operation, { amount: 1 }, { input: (_value, step) => ({ step }), result: result => result.ok }, { signal });
  const exactSimple: Equal<typeof simple, Promise<Result<{ total: number }, 'Negative' | 'Offline'>>> = true;
  const exactDetail: Equal<Awaited<typeof detail>['result'], Result<{ total: number }, 'Negative' | 'Offline'>> = true;
  const exactCapture: Equal<Awaited<typeof captured>['observations'], readonly StepObservation<{ step: string }, boolean>[]> = true;
  if (false) {
    // @ts-expect-error The third detailed argument remains capture, never options.
    void app.executeDetailed(operation, { amount: 1 }, { signal });
    // @ts-expect-error Signal must be a Web AbortSignal.
    void app.execute(operation, { amount: 1 }, { signal: 'cancel' });
    // @ts-expect-error Options must not widen operation inputs.
    void app.execute(operation, { amount: 'wrong' }, { signal });
    // @ts-expect-error Execute has no capture argument.
    void app.execute(operation, { amount: 1 }, { input: () => null, result: () => null });
  }
  return { exactSimple, exactDetail, exactCapture };
}
export async function verifyOptions() {
  const controller = new AbortController();
  let reads = 0;
  const options = { get signal() { reads++; return controller.signal; } };
  const result = await app.execute(operation, { amount: 1 }, options);
  if (!result.ok || result.value.total !== 2 || reads === 0 || !scopeCountMatches(1)) throw new Error('PublicControlPortFailed');
  const report = await app.executeDetailed(operation, { amount: 2 }, undefined, { signal: controller.signal });
  if (!report.result.ok || report.result.value.total !== 3 || !scopeCountMatches(2)) throw new Error('PublicDetailedControlFailed');
  console.log('Default Effect runtime: cancellation options, capture inference and scoped resource lifecycle verified.');
}
await verifyOptions();
