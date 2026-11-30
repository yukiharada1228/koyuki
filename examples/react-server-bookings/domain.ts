import { ok, err, workflow, type Result } from 'koyuki/core';
import type { Booking, ActorId } from './model.js';
export type RuleError = 'Forbidden' | 'AlreadyCancelled' | 'VersionExhausted';
// The domain knows neither React nor the database.
export const cancelBooking = workflow('authorize-cancellation',
  ({ booking, actor }: { booking: Booking; actor: ActorId }): Result<Booking, RuleError> => {
    if (booking.owner !== actor) return err('Forbidden');
    if (booking.kind !== 'booked') return err('AlreadyCancelled');
    return booking.version < Number.MAX_SAFE_INTEGER ? ok(booking) : err('VersionExhausted');
  }).then('cancel', booking => ok({ ...booking, kind: 'cancelled' as const, version: booking.version + 1 }));
