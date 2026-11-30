import { BookingRepository } from './repository.js';
import { startBookingService, cancellation } from './app.js';
import { parseActorId, parseBooking, parseCancelInput } from './model.js';
const actor = parseActorId('alice');
const booking = parseBooking({ id: 'one', owner: 'alice', kind: 'booked', version: 1 });
const input = parseCancelInput({ id: 'one', requestId: 'cancel-one', expectedVersion: 1 });
if (!actor.ok || !booking.ok || !input.ok) throw new Error('Invalid initial booking input');
const repository = new BookingRepository();
repository.seed(booking.value);
const app = await startBookingService(repository, actor.value, async event => { console.log('notification', event); });
try {
  console.log('first', await app.execute(cancellation, input.value));
  console.log('retry', await app.execute(cancellation, input.value));
} finally {
  await app.unmountAsync();
  repository.close();
}
