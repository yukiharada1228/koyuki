/** @jsx h */
import * as v from 'valibot';
import { schemaParser, workflow, ok, err, type Result } from 'koyuki';
import { h, createContext, useContext, defineResource, defineOperation, Operation, createApplicationTemplate } from 'koyuki/experimental';
// Brands and state choices belong to this domain, not to the framework.
export const BookingId = v.pipe(v.string(), v.trim(), v.nonEmpty(), v.brand('BookingId'));
export const ActorId = v.pipe(v.string(), v.trim(), v.nonEmpty(), v.brand('ActorId'));
export const parseInput = schemaParser(v.strictObject({ id: BookingId }));
export const parseActor = schemaParser(ActorId);
export const BookingSchema = v.variant('kind', [
  v.object({ kind: v.literal('booked'), id: BookingId, owner: ActorId }),
  v.object({ kind: v.literal('cancelled'), id: BookingId, owner: ActorId }),
]);
export const restoreBooking = schemaParser(BookingSchema);
export type Booking = v.InferOutput<typeof BookingSchema>;
export type Input = v.InferOutput<typeof BookingId>;
export interface Repository {
  load(id: Input): Promise<Result<unknown, 'Missing'>>;
  save(booking: Booking): Promise<Result<Booking, 'Conflict'>>;
}
export const Bookings = createContext<Repository>();
export const Actor = createContext<v.InferOutput<typeof ActorId>>();
const current = defineResource('schema-booking.current', () => {
  const repository = useContext(Bookings);
  return async ({ id }: { id: Input }) => {
    const loaded = await repository.load(id);
    return loaded.ok ? restoreBooking(loaded.value) : loaded;
  };
});
const actor = defineResource('schema-booking.actor', () => {
  const value = useContext(Actor); return () => ok(value);
});
export const cancel = workflow('authorize-cancel', ({ booking, actor }: { booking: Booking; actor: v.InferOutput<typeof ActorId> }) =>
  booking.owner !== actor ? err('Forbidden' as const)
    : booking.kind !== 'booked' ? err('AlreadyCancelled' as const) : ok(booking)
).then('cancel', booking => ok({ ...booking, kind: 'cancelled' as const }));
export const cancellation = defineOperation('schema-booking.cancel.v1', {
  needs: { booking: current, actor }, execute: cancel,
  useSave: () => { const repository = useContext(Bookings); return (booking: Booking) => repository.save(booking); },
});
export function createBookingApp(repository: Repository) {
  return createApplicationTemplate(<Bookings.Provider value={repository}><Operation operation={cancellation} /></Bookings.Provider>);
}
// Authentication is the host's responsibility. Never take actor from request body.
export async function cancelRequest(repository: Repository, body: unknown, authenticatedId: unknown) {
  const input = await parseInput(body); if (!input.ok) return input;
  const actor = await parseActor(authenticatedId); if (!actor.ok) return actor;
  return createBookingApp(repository).scope(children => <Actor.Provider value={actor.value}>{children}</Actor.Provider>)
    .execute(cancellation, input.value);
}
