import { ok, err, type Receipt, type Result, type Execution } from '../framework/index.js';
import type { EventEnvelope } from '../framework/authoring.js';
import type { ShippingRepository, ShippingRequest, ShippingActor, Shipment, ShippingStorageError } from './application.js';
import type { Order, ValidShipping, QuoteRequest, ShippingDecision } from './domain.js';
/** Comparison adapter, not a durable DB: CAS+receipt+outbox change synchronously in one turn. */
export class MemoryShipping implements ShippingRepository {
  readonly orders = new Map<string, Order>();
  readonly receipts = new Map<string, { fingerprint: string; value: Shipment }>();
  readonly outbox: EventEnvelope[] = [];
  readonly calls: string[] = [];
  record = true;
  fee = 500;
  quoteUnavailable = false;
  failSave = false;
  private recordCall(call: string) { if (this.record) this.calls.push(call); }
  private identity(request: ShippingRequest, actor: ShippingActor) {
    if (!request.requestId.trim() || !actor.id.trim()) return null;
    const input = request.input;
    // This sample's external input accepts JSON scalars only; validation is still domain-owned.
    if (![input.orderId, input.country, input.weightGrams].every(value => value === null || ['string', 'number', 'boolean', 'undefined'].includes(typeof value))) return null;
    return { key: JSON.stringify(['shipping.dispatch.v1', actor.id, request.requestId]), fingerprint: JSON.stringify([input.orderId, input.country, input.weightGrams].map(value => [typeof value, String(value)])) };
  }
  receipt(request: ShippingRequest, actor: ShippingActor): Result<Receipt<Shipment>, ShippingStorageError> {
    this.recordCall(`receipt:${actor.id}`);
    const identity = this.identity(request, actor); if (!identity) return err({ kind: 'InvalidRequest' });
    const found = this.receipts.get(identity.key);
    return !found ? ok({ kind: 'missing' }) : found.fingerprint === identity.fingerprint ? ok({ kind: 'found', value: { ...found.value } }) : err({ kind: 'IdempotencyConflict' });
  }
  async loadOrder(request: ValidShipping) {
    this.recordCall('load'); const order = this.orders.get(request.orderId);
    return order ? ok({ request, order: { ...order } }) : err({ kind: 'OrderNotFound' as const });
  }
  async quote(command: QuoteRequest) {
    this.recordCall(`quote:${command.service}`);
    return this.quoteUnavailable ? err({ kind: 'QuoteUnavailable' as const }) : ok({ command, feeYen: this.fee });
  }
  async commit(decision: ShippingDecision, request: ShippingRequest, actor: ShippingActor, events: readonly EventEnvelope[]): Promise<Result<Execution<Shipment>, ShippingStorageError>> {
    this.recordCall('save');
    const identity = this.identity(request, actor); if (!identity) return err({ kind: 'InvalidRequest' });
    const receipt = this.receipts.get(identity.key);
    if (receipt) return receipt.fingerprint === identity.fingerprint ? ok({ kind: 'replayed', value: { ...receipt.value } }) : err({ kind: 'IdempotencyConflict' });
    const order = this.orders.get(decision.orderId);
    if (this.failSave || !order || order.status !== 'open' || order.version !== decision.expectedVersion) return err({ kind: 'SaveConflict' });
    const publications = structuredClone(events);
    const value = { orderId: order.id, version: order.version + 1 };
    this.orders.set(order.id, { ...order, version: value.version, status: 'shipped' });
    this.receipts.set(identity.key, { fingerprint: identity.fingerprint, value }); this.outbox.push(...publications);
    return ok({ kind: 'committed', value: { ...value } });
  }
}
