/** @jsx h */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ok, err, type Result, type Execution, type ReplayInputError } from './framework/index.js';
import { h, createApplication, Operation, On, defineOperation, type ExecutionScopeOptions, type BusinessOperation } from './framework/authoring.js';

import { createShippingApp, shipment, Shipping, Shipper, Shipments, shipmentCreated, type ShippingRequest, type Shipment, type ShippingStorageError } from './shipping/application.js';
import { MemoryShipping } from './shipping/memory.js';
import { createLegacyShippingApp, legacyShipment } from './experiments/effect-comparison/shipping-baseline.js';
import { createShippingAction } from './shipping/feature.js';
import { validateShipping, selectService, acceptQuote } from './shipping/domain.js';
const actor = { id: 'dispatcher', canShip: true };
export const request: ShippingRequest = { requestId: 'send-one', input: { orderId: 'one', country: 'JP', weightGrams: 1000 } };
function repository() { const storage = new MemoryShipping(); storage.orders.set('one', { id: 'one', status: 'open', version: 1, totalYen: 10000 }); return storage; }
for (const label of ['default', 'scoped'] as const) {
  const engine = (): ExecutionScopeOptions | undefined => label === 'scoped' ? {} : undefined;
  test(`${label}: shipping preserves original business results, service branches and IO order`, async () => {
    for (const country of ['JP', 'US']) {
      const storage = repository(), old = repository(); const call = { ...request, input: { ...request.input, country } };
      const report = await createShippingApp(storage, actor, engine()).executeDetailed(shipment, call, { input: (_value, step) => step, result: result => result.ok });
      const legacy = await createShippingAction({ loadOrder: old.loadOrder.bind(old), quote: old.quote.bind(old), save: async decision => { const r = await old.commit(decision, call, actor, []); if (!r.ok) throw new Error('Unexpected baseline fixture commit failure'); return ok(r.value.value); } }).run(call.input);
      assert(report.result.ok); assert.deepEqual(report.result.value, { kind: 'committed', value: { orderId: 'one', version: 2 } });
      assert.deepEqual(report.result.value.value, legacy.ok ? legacy.value : legacy);
      assert.deepEqual(storage.calls.filter(call => !call.startsWith('receipt:')), ['load', `quote:${country === 'JP' ? 'domestic' : 'international'}`, 'save']);
      assert(report.attempt?.trace?.some(row => row.step === 'accept-shipping-quote'));
      assert(report.observations.some(row => row.step === 'resource:select-shipping-service'));
      const replay = await createShippingApp(storage, actor, engine()).execute(shipment, call);
      assert(replay.ok); assert.equal(replay.value.kind, 'replayed'); assert.equal(storage.calls.filter(call => call === 'save').length, 1); assert.equal(storage.outbox.length, 1);
    }
  });
  test(`${label}: shipping failures stop dependent reads and save`, async () => {
    for (const mode of ['input', 'missing', 'closed', 'quote', 'fee', 'save', 'defect'] as const) {
      const storage = repository(); let call = request;
      if (mode === 'input') call = { ...request, input: { ...request.input, country: 'XX' } };
      if (mode === 'missing') storage.orders.clear();
      if (mode === 'closed') storage.orders.set('one', { id: 'one', status: 'shipped', version: 1, totalYen: 10000 });
      storage.quoteUnavailable = mode === 'quote'; storage.fee = mode === 'fee' ? 20000 : 500; storage.failSave = mode === 'save';
      const defect = new Error('carrier-defect'); if (mode === 'defect') storage.quote = async () => { throw defect; };
      const old = repository(); old.orders.clear(); for (const [id, order] of storage.orders) old.orders.set(id, { ...order });
      old.quoteUnavailable = storage.quoteUnavailable; old.fee = storage.fee; old.failSave = storage.failSave;
      if (mode === 'defect') old.quote = async () => { throw defect; };
      const running = createShippingApp(storage, actor, engine()).execute(shipment, call);
      const baseline = createLegacyShippingApp(old, actor).execute(legacyShipment, call);
      if (mode === 'defect') { await assert.rejects(running, cause => cause === defect); await assert.rejects(baseline, cause => cause === defect); }
      else { const result = await running; assert.deepEqual(result, await baseline); assert(!result.ok); assert.equal(result.error.kind, { input: 'InvalidShipping', missing: 'OrderNotFound', closed: 'OrderClosed', quote: 'QuoteUnavailable', fee: 'ShippingTooExpensive', save: 'SaveConflict' }[mode]); }
      if (mode === 'input') assert(!storage.calls.includes('load'));
      if (['input', 'missing', 'closed'].includes(mode)) assert(!storage.calls.some(call => call.startsWith('quote:')));
      assert.equal(storage.outbox.length, 0); assert.equal(storage.receipts.size, 0);
      assert.equal(storage.calls.filter(call => call === 'save').length, mode === 'save' ? 1 : 0);
    }
  });
  test(`${label}: shipping guard precedes receipt IO, isolates callers and rejects mismatched replay`, async () => {
    const storage = repository();
    await assert.rejects(createShippingApp(storage, { ...actor, canShip: false }, engine()).execute(shipment, request), /ExecutionDenied/); assert.deepEqual(storage.calls, []);
    const app = createShippingApp(storage, actor, engine());
    const results = await Promise.all([app.execute(shipment, request), app.execute(shipment, request)]);
    assert(results.every(result => result.ok)); assert.equal(storage.orders.get('one')?.version, 2); assert.equal(storage.receipts.size, 1); assert.equal(storage.outbox.length, 1);
    const conflict = await app.execute(shipment, { ...request, input: { ...request.input, country: 'US' } }); assert.deepEqual(conflict, err({ kind: 'IdempotencyConflict' }));
    const other = await createShippingApp(storage, { id: 'other', canShip: true }, engine()).execute(shipment, request); assert.deepEqual(other, err({ kind: 'OrderClosed' }));
  });
  test(`${label}: shipping save failure stops delivery; notification failure preserves committed result`, async () => {
    const notice = defineOperation('shipping.notice', () => ({ load: async (value: Shipment) => ok(value), execute: (value: Shipment) => ok(value), save: async (_value: Shipment) => err('Offline') }));
    for (const failSave of [true, false]) {
      const storage = repository(); storage.failSave = failSave;
      const app = createApplication(<Shipping.Provider value={storage}><Shipper.Provider value={actor}><Shipments /><On event={shipmentCreated} operation={notice} /></Shipper.Provider></Shipping.Provider>, { scope: engine() });
      const report = await app.executeDetailed(shipment, request);
      assert.equal(report.result.ok, !failSave); assert.equal(report.deliveries.length, failSave ? 0 : 1);
      if (!failSave) { assert.equal(report.deliveries[0]?.status, 'error'); assert.equal(storage.orders.get('one')?.version, 2); }
    }
  });
}
test('original Process adapter and Resource adapter retain the same replay contract', async () => {
  const before = repository(), after = repository();
  const old = createLegacyShippingApp(before, actor), modern = createShippingApp(after, actor, {});
  for (let attempt = 0; attempt < 2; attempt++) assert.deepEqual(await modern.execute(shipment, request), await old.execute(legacyShipment, request));
  assert.deepEqual(after.calls, before.calls); assert.deepEqual(after.orders.get('one'), before.orders.get('one'));
});
// Exact public inference and refusal controls, also compiled in the tarball consumer.
type RuleErrors = ReturnType<typeof validateShipping> | ReturnType<typeof selectService> | ReturnType<typeof acceptQuote>;
type Failure<R> = R extends { ok: false; error: infer E } ? E : never;
type ExpectedError = Failure<RuleErrors> | ShippingStorageError | { kind: 'OrderNotFound' } | { kind: 'CorruptOrder' } | { kind: 'QuoteUnavailable' } | ReplayInputError;
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
const app = createShippingApp(repository(), actor);
const typed = () => app.execute(shipment, request);
const exact: Equal<ReturnType<typeof typed>, Promise<Result<Execution<Shipment>, ExpectedError>>> = true;
if (false) {
  // @ts-expect-error requestId cannot be confused with a number.
  void app.execute(shipment, { requestId: 1, input: request.input });
  // @ts-expect-error Input envelope is required.
  void app.execute(shipment, { requestId: 'x', orderId: 'one' });
}
void exact;
