import { cancelRequest, parseInput, parseActor, type Repository } from './booking.js';
import { ok, err } from 'koyuki';
function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
let loads = 0, saves = 0;
let stored: unknown = { kind: 'booked', id: 'one', owner: 'alice' };
const repository: Repository = {
  async load() { loads++; return ok(stored); },
  async save(booking) { saves++; stored = booking; return ok(booking); },
};
check(!(await cancelRequest(repository, { id: ' ' }, 'alice')).ok, 'InvalidInput');
check(!(await cancelRequest(repository, { id: 'one', actor: 'alice' }, 'alice')).ok, 'ExtraActor');
check(loads === 0 && saves === 0, 'InvalidInputPerformedIO');
check(!(await cancelRequest(repository, { id: 'one' }, 'bob')).ok && saves === 0, 'UnauthorizedSave');
stored = { kind: 'unknown', id: 'one', owner: 'alice' };
const corrupt = await cancelRequest(repository, { id: 'one' }, 'alice');
check(!corrupt.ok && typeof corrupt.error === 'object' && corrupt.error.kind === 'SchemaValidationFailed', 'CorruptStorage');
stored = { kind: 'booked', id: 'one', owner: 'alice' };
check((await cancelRequest(repository, { id: ' one ' }, 'alice')).ok && Number(saves) === 1, 'TransformedInput');
check(!(await cancelRequest(repository, { id: 'one' }, 'alice')).ok && Number(saves) === 1, 'RepeatSaved');
stored = { kind: 'booked', id: 'one', owner: 'alice' };
const failed = await cancelRequest({ ...repository, save: async () => err('Conflict') }, { id: 'one' }, 'alice');
check(!failed.ok && failed.error === 'Conflict', 'SaveErrorLost');
const input = await parseInput({ id: 'one' }), actor = await parseActor('alice');
if (input.ok && actor.ok) {
  // @ts-expect-error ActorId and BookingId must remain distinct through Standard Schema inference.
  const wrong: typeof input.value.id = actor.value;
  void wrong;
}
console.log('Schema boundary: invalid input before IO, storage restore, brands, authorization, save failure and repeated command verified.');
