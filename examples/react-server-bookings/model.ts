import * as v from 'valibot';
import { ok, err, type Result } from 'koyuki/core';

// Preserve stable string values. Reject padding instead of silently renaming IDs.
const identifier = v.pipe(v.string(), v.minLength(1), v.check(value => value === value.trim()));
const BookingIdSchema = v.pipe(identifier, v.brand('BookingId'));
const ActorIdSchema = v.pipe(identifier, v.brand('ActorId'));
const BookingSchema = v.object({
  id: BookingIdSchema,
  owner: ActorIdSchema,
  kind: v.picklist(['booked', 'cancelled']),
  version: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(Number.MAX_SAFE_INTEGER)),
});
const CancelInputSchema = v.object({
  id: BookingIdSchema,
  requestId: v.pipe(v.string(), v.check(value => value.trim().length > 0)),
  expectedVersion: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(Number.MAX_SAFE_INTEGER)),
});
export type BookingId = v.InferOutput<typeof BookingIdSchema>;
export type ActorId = v.InferOutput<typeof ActorIdSchema>;
export type Booking = Readonly<v.InferOutput<typeof BookingSchema>>;
export type CancelInput = Readonly<v.InferOutput<typeof CancelInputSchema>>;

export function parseActorId(raw: unknown): Result<ActorId, 'InvalidActorId'> {
  const parsed = v.safeParse(ActorIdSchema, raw);
  return parsed.success ? ok(parsed.output) : err('InvalidActorId');
}
export function parseBooking(raw: unknown): Result<Booking, 'InvalidBooking'> {
  const parsed = v.safeParse(BookingSchema, raw);
  return parsed.success ? ok(parsed.output) : err('InvalidBooking');
}
export function parseBookings(raw: unknown): Result<readonly Booking[], 'InvalidBooking'> {
  const parsed = v.safeParse(v.array(BookingSchema), raw);
  return parsed.success ? ok(parsed.output) : err('InvalidBooking');
}
export function parseCancelInput(raw: unknown): Result<CancelInput, 'InvalidInput'> {
  const parsed = v.safeParse(CancelInputSchema, raw);
  return parsed.success ? ok(parsed.output) : err('InvalidInput');
}
