import { useMemo } from 'react';
import { process } from 'koyuki';
import { ok, err, workflow, type Result } from 'koyuki/core';
import { defineServerOperation } from 'koyuki/react-server';
import { parseBooking, type Booking, type ActorId } from './model.js';

export interface ReservationStore {
  list(owner: ActorId): readonly Booking[];
  create(booking: Booking): Promise<Result<Booking, 'Conflict'>>;
}
export const listBookings = defineServerOperation<void, readonly Booking[]>('booking.list');
export type NewBooking = { room: string; date: string; time: string; title: string };
const rooms = ['青葉', '白樺', '琥珀'];
export const validateNewBooking = workflow('booking.validate', (raw: unknown): Result<NewBooking, 'InvalidInput'> => {
  if (!raw || typeof raw !== 'object') return err('InvalidInput');
  const input = raw as Record<string, unknown>;
  if (typeof input.title !== 'string' || !input.title.trim() || input.title.trim().length > 40 ||
    typeof input.room !== 'string' || !rooms.includes(input.room) ||
    typeof input.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.date) ||
    !Number.isFinite(Date.parse(input.date)) || new Date(input.date).toISOString().slice(0, 10) !== input.date ||
    typeof input.time !== 'string' || !['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00'].includes(input.time)) return err('InvalidInput');
  return ok({ room: input.room, date: input.date, time: input.time, title: input.title.trim() });
});
export function createReservation(store: ReservationStore, actor: ActorId) {
  return process<unknown>().through(validateNewBooking)
    .effect('booking.create', input => {
      const booking = parseBooking({ id: JSON.stringify([input.room, input.date, input.time, input.title, crypto.randomUUID()]), owner: actor, kind: 'booked', version: 1 });
      if (!booking.ok) throw new Error('InvalidGeneratedBooking');
      return store.create(booking.value);
    });
}
export type CreationReport = Awaited<ReturnType<ReturnType<typeof createReservation>['runDetailed']>>;
export const createBooking = defineServerOperation<unknown, Promise<CreationReport>>('booking.create');
export function ReservationService({ store, actor }: { store: ReservationStore; actor: ActorId }) {
  if (!actor) throw Error('ReservationService requires an authenticated actor');
  const command = useMemo(() => createReservation(store, actor), [store, actor]);
  return <>
    <listBookings.Component onExecute={() => store.list(actor)} />
    <createBooking.Component onExecute={input => command.runDetailed(input)} />
  </>;
}
