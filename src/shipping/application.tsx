/** @jsx h */
import { ok, err, type Result, type Receipt, type Execution } from '../framework/index.js';
import { h, createContext, useContext, defineResource, defineOperation, defineEvent, emit, Operation, Guard, createApplication, type EventEnvelope, type ExecutionScopeOptions } from '../framework/authoring.js';
import { validateShipping, selectService, quoteWorkflow, type ShippingInput, type ValidShipping, type LoadedShipping, type QuoteRequest, type ShippingDecision } from './domain.js';
import type { ShippingPorts } from './feature.js';
export interface ShippingRequest { readonly requestId: string; readonly input: ShippingInput }
export interface ShippingActor { readonly id: string; readonly canShip: boolean }
export interface Shipment { readonly orderId: string; readonly version: number }
export type ShippingStorageError = { kind: 'SaveConflict' } | { kind: 'IdempotencyConflict' } | { kind: 'InvalidRequest' };
export interface ShippingRepository extends Pick<ShippingPorts, 'loadOrder' | 'quote'> {
  receipt(request: ShippingRequest, actor: ShippingActor): Result<Receipt<Shipment>, ShippingStorageError> | Promise<Result<Receipt<Shipment>, ShippingStorageError>>;
  commit(decision: ShippingDecision, request: ShippingRequest, actor: ShippingActor, events: readonly EventEnvelope[]): Promise<Result<Execution<Shipment>, ShippingStorageError>>;
}
export const Shipping = createContext<ShippingRepository>();
export const Shipper = createContext<ShippingActor>();
export const shipmentCreated = defineEvent<Shipment>('shipping.dispatched.v1', { external: true });
const valid = defineResource('validate-shipping', () => (request: ShippingRequest) => validateShipping(request.input));
const order = defineResource('load-shipping-order', { needs: { valid }, useLoad: () => {
  const repository = useContext(Shipping); return ({ valid }: { valid: ValidShipping }) => repository.loadOrder(valid);
} });
const service = defineResource('select-shipping-service', { needs: { order }, useLoad: () => ({ order }: { order: LoadedShipping }) => selectService(order) });
const quote = defineResource('fetch-shipping-quote', { needs: { service }, useLoad: () => {
  const repository = useContext(Shipping); return ({ service }: { service: QuoteRequest }) => repository.quote(service);
} });
export function useShippingSave() {
  const repository = useContext(Shipping), actor = Object.freeze({ ...useContext(Shipper) });
  return (decision: ShippingDecision, request: ShippingRequest, events: readonly EventEnvelope[]) => repository.commit(decision, request, actor, events);
}
export function useShippingReplay() {
  const repository = useContext(Shipping), actor = Object.freeze({ ...useContext(Shipper) });
  return { lookup: (request: ShippingRequest) => repository.receipt(request, actor), resolveAfter: (error: { kind: string }) => error.kind === 'SaveConflict' || error.kind === 'OrderClosed' };
}
export const shipment = defineOperation('shipping.dispatch.v1', {
  needs: quote, execute: quoteWorkflow, useSave: useShippingSave, useReplay: useShippingReplay,
  emits: [emit(shipmentCreated, (decision: ShippingDecision) => ({ orderId: decision.orderId, version: decision.expectedVersion + 1 }))],
});
export function Shipments() {
  return <Guard useCheck={() => { const actor = Object.freeze({ ...useContext(Shipper) }); return () => actor.canShip ? ok(undefined) : err('ShippingForbidden'); }}><Operation operation={shipment} /></Guard>;
}
export function createShippingApp(repository: ShippingRepository, actor: ShippingActor, scope?: ExecutionScopeOptions) {
  return createApplication(<Shipping.Provider value={repository}><Shipper.Provider value={actor}><Shipments /></Shipper.Provider></Shipping.Provider>, { scope });
}
