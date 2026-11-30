import { defineAction, withReplay, process, ok } from 'koyuki';
import { cancelBooking } from './domain.js';
import type { Booking, CancelInput, ActorId } from './model.js';
import type { CancellationRepository } from './ports.js';

export function createCancellation(repository: CancellationRepository, actor: ActorId) {
  type Loaded = { booking: Booking; actor: ActorId; input: CancelInput };
  const decision = process<Loaded>().through(cancelBooking);
  const action = defineAction({
    loadName: 'booking.load',
    load: async (input: CancelInput) => {
      const loaded = await repository.load(input);
      return loaded.ok ? ok({ booking: loaded.value, actor, input }) : loaded;
    },
    mutation: process<Loaded>()
      .effect('booking.decide', decision, (context, booking) => ({ input: context.input, booking }))
      .effect('booking.save', context => repository.save(context.booking, context.input, actor)),
  });
  return withReplay(action, {
    lookup: input => repository.lookup(input, actor),
    resolveAfter: error => error === 'Conflict' || error === 'AlreadyCancelled' || error === 'StorageUnavailable',
  });
}
