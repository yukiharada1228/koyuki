import type { Result, Execution, Receipt } from 'koyuki';
import type { Booking, CancelInput, ActorId } from './model.js';

export type StorageError = 'Missing' | 'Conflict' | 'IdempotencyConflict' | 'StorageUnavailable';
export type Notification = Readonly<{ id: string; type: 'booking.cancelled'; booking: Booking }>;

/** Required by the application; implementations own atomic commit and replay. */
export interface CancellationRepository {
  load(input: CancelInput): Promise<Result<Booking, 'Missing'>>;
  lookup(input: CancelInput, actor: ActorId): Result<Receipt<Booking>, 'IdempotencyConflict'>;
  save(booking: Booking, input: CancelInput, actor: ActorId): Promise<Result<Execution<Booking>, StorageError>>;
}
export interface BookingServiceRepository extends CancellationRepository {
  subscribe(listener: () => void): () => void;
  deliver(notify: (event: Notification) => Promise<void>): Promise<readonly unknown[]>;
}
