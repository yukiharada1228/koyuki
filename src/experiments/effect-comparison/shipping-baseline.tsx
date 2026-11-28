/** @jsx h */
// Comparison-only: original shipping Process sequence; save/replay use the same host boundary.
import { process, ok } from '../../framework/index.js';
import { h, useContext, defineOperation, Operation, Guard, createApplication } from '../../framework/authoring.js';
import { inputWorkflow, serviceWorkflow, quoteWorkflow } from '../../shipping/domain.js';
import { Shipping, Shipper, useShippingSave, useShippingReplay, type ShippingRequest, type ShippingRepository, type ShippingActor } from '../../shipping/application.js';
// Hook resolves only dependencies; original sequence is retained for the comparison.
function useLegacyProcess() {
  const repository = useContext(Shipping);
  return process<ShippingRequest['input']>().through(inputWorkflow)
    .effect('load-order', repository.loadOrder.bind(repository)).through(serviceWorkflow)
    .effect('fetch-shipping-quote', repository.quote.bind(repository)).through(quoteWorkflow);
}
// A custom Hook may build the declaration inside the same Provider frame.
export const legacyShipment = defineOperation('shipping.dispatch.v1', () => ({
  load: async (request: ShippingRequest) => ok(request.input), execute: useLegacyProcess(),
  save: useShippingSave(), replay: useShippingReplay(),
}));
export function createLegacyShippingApp(repository: ShippingRepository, actor: ShippingActor) {
  return createApplication(<Shipping.Provider value={repository}><Shipper.Provider value={actor}>
    <Guard useCheck={() => { const actor = Object.freeze({ ...useContext(Shipper) }); return () => actor.canShip ? ok(undefined) : { ok: false, error: 'ShippingForbidden' }; }}><Operation operation={legacyShipment} /></Guard>
  </Shipper.Provider></Shipping.Provider>);
}
