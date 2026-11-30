import { createCancellation } from './cancellation.js';
import type { CancellationRepository } from './ports.js';
import { ok, err } from 'koyuki/core';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { BookingRepository, type Notification } from './repository.js';
import { startBookingService, BookingService, cancellation, status } from './app.js';
import { createServerRoot } from 'koyuki/react-server';
import { ReservationService, listBookings } from './demo-service.js';
import { parseCancelInput, parseBooking, parseActorId } from './model.js';

function actor(raw: string) { const parsed = parseActorId(raw); assert.ok(parsed.ok); return parsed.value; }
function booking(raw: unknown) { const parsed = parseBooking(raw); assert.ok(parsed.ok); return parsed.value; }
function cancelInput(raw: unknown) { const parsed = parseCancelInput(raw); assert.ok(parsed.ok); return parsed.value; }
const initial = booking({ id: 'one', owner: 'alice', kind: 'booked', version: 1 });
const request = cancelInput({ id: 'one', requestId: 'cancel-one', expectedVersion: 1 });
async function until(check: () => boolean) {
  const deadline = Date.now() + 3000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error('React lifecycle did not settle');
    await setImmediate();
  }
}

test('owned root composes independent booking components with explicit notification and actor props', async () => {
  const repository = new BookingRepository();
  repository.seed(initial);
  repository.seed(booking({ ...initial, id: 'two', owner: actor('bob') }));
  const delivered: Notification[] = [];
  const root = createServerRoot();
  try {
    if (false) {
      // @ts-expect-error a caller must explicitly configure notifications
      <BookingService repository={repository} actor={actor("alice")} />;
      // @ts-expect-error the reservation component receives its own actor
      <ReservationService store={repository} />;
      // @ts-expect-error BookingId must not become the authenticated ActorId
      <BookingService repository={repository} actor={request.id} notify={async () => {}} />;
      // @ts-expect-error ActorId must not become the operation's BookingId
      root.execute(cancellation, { ...request, id: actor('alice') });
      // @ts-expect-error the startup helper also preserves the actor's role
      startBookingService(repository, request.id, async () => {});
      // @ts-expect-error repository lookups require a BookingId, not an ActorId
      repository.read(actor('alice'));
    }
    await root.renderAsync(<>
      <BookingService repository={repository} actor={actor("alice")} notify={async event => { delivered.push(event); }} />
      <ReservationService store={repository} actor={actor("bob")} />
    </>);
    await until(() => repository.subscriptions === 1);
    assert.equal(repository.receiptCount, 0);
    assert.deepEqual(repository.read(request.id), initial);
    assert.deepEqual((await root.execute(listBookings, undefined)).map(booking => booking.id), ['two']);
    const report = await root.execute(cancellation, request);
    assert.ok(report.result.ok);
    assert.equal(report.result.value.kind, 'committed');
    assert.equal(delivered.length, 1);
    assert.equal(delivered[0]?.booking.owner, 'alice');
    assert.deepEqual(report.deliveryFailures, []);
    assert.deepEqual((await root.execute(listBookings, undefined)).map(booking => booking.owner), ['bob']);
    const replay = await root.execute(cancellation, request);
    assert.ok(replay.result.ok);
    assert.equal(replay.result.value.kind, 'replayed');
    assert.equal(delivered.length, 1);
  } finally {
    await root.unmountAsync();
    await until(() => repository.subscriptions === 0);
    repository.close();
  }
});

test('model parsers validate distinct IDs without trimming stable values', () => {
  for (const raw of ['', ' alice', 'alice ', 42, null]) assert.equal(parseActorId(raw).ok, false);
  assert.equal(parseCancelInput({ ...request, id: ' one' }).ok, false);
  assert.equal(parseBooking({ ...initial, kind: 'unknown' }).ok, false);
  assert.equal(parseBooking({ ...initial, version: Number.MAX_SAFE_INTEGER + 1 }).ok, false);
  const parsed = parseCancelInput({ id: 'one', requestId: ' retry ', expectedVersion: 1, actor: 'untrusted' });
  assert.ok(parsed.ok);
  assert.equal(parsed.value.requestId, ' retry ');
  assert.equal('actor' in parsed.value, false);
});

test('version exhaustion is a business failure with no save', async () => {
  let saves = 0;
  const maximum = cancelInput({ ...request, expectedVersion: Number.MAX_SAFE_INTEGER });
  const port: CancellationRepository = {
    load: async () => ok(booking({ ...initial, version: Number.MAX_SAFE_INTEGER })),
    lookup: () => ok({ kind: 'missing' }),
    save: async () => { saves++; throw new Error('Must not save an overflowing version'); },
  };
  const result = await createCancellation(port, actor('alice')).run(maximum);
  assert.deepEqual(result, { ok: false, error: 'VersionExhausted' });
  assert.equal(saves, 0);
});

test('stored rows, receipt identities and notifications are validated before use', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'koyuki-booking-corruption-'));
  const filename = join(directory, 'bookings.sqlite');
  const repository = new BookingRepository(filename), database = new DatabaseSync(filename);
  try {
    repository.seed(initial);
    const committed = await createCancellation(repository, actor('alice')).run(request);
    assert.ok(committed.ok);
    database.prepare("UPDATE bookings SET kind='unexpected'").run();
    assert.throws(() => repository.read(request.id), /CorruptStoredBooking/);
    database.prepare("UPDATE receipts SET value=?").run(JSON.stringify({ ...initial, id: 'other', kind: 'cancelled', version: 2 }));
    assert.throws(() => repository.lookup(request, actor('alice')), /CorruptStoredReceipt/);
    database.prepare("UPDATE outbox SET body=?").run(JSON.stringify({ id: 'wrong-event', type: 'booking.cancelled', booking: { ...initial, kind: 'cancelled', version: 2 } }));
    let notified = 0;
    const failures = await repository.deliver(async () => { notified++; });
    assert.equal(failures.length, 1);
    assert.equal(notified, 0);
    assert.equal(repository.pendingNotifications, 1);
  } finally { database.close(); repository.close(); rmSync(directory, { recursive: true, force: true }); }
});

test('ordinary React Providers isolate actors; save, replay, notifications and trace survive the adapter', async () => {
  const repository = new BookingRepository();
  repository.seed(initial);
  const delivered: Notification[] = [];
  const notify = async (event: Notification) => { delivered.push(event); };
  const alice = await startBookingService(repository, actor('alice'), notify);
  const bob = await startBookingService(repository, actor('bob'), notify);
  try {
    await until(() => repository.subscriptions === 2);
    assert.deepEqual(repository.read(request.id), initial);
    assert.equal(repository.receiptCount, 0);
    const forbidden = await bob.execute(cancellation, request);
    assert.deepEqual(forbidden.result, { ok: false, error: 'Forbidden' });
    assert.equal(repository.receiptCount, 0);
    const first = await alice.execute(cancellation, request);
    assert(first.result.ok && first.result.value.kind === 'committed');
    assert(first.attempt && first.attempt.trace);
    const steps = first.attempt.trace.map(item => item.step);
    for (const expected of ['authorize-cancellation', 'cancel', 'booking.save']) assert(steps.includes(expected), `Missing domain trace: ${expected}`);
    assert.equal(delivered.length, 1);
    const again = await alice.execute(cancellation, request);
    assert(again.result.ok && again.result.value.kind === 'replayed');
    assert.equal(again.attempt, null);
    assert.equal(delivered.length, 1);
    assert.equal(repository.receiptCount, 1);
    assert.equal(repository.read(request.id)!.version, 2);
    const conflict = await alice.execute(cancellation, { ...request, expectedVersion: 2 });
    assert.deepEqual(conflict.result, { ok: false, error: 'IdempotencyConflict' });
    await until(() => repository.subscriptions === 2);
    // A render commit marker lets pending React state updates settle without prescribing sync setState.
    let state = await alice.execute(status, undefined);
    const deadline = Date.now() + 3000;
    while (state.pending !== 0 || state.completed !== 1) {
      assert(Date.now() < deadline);
      await setImmediate();
      state = await alice.execute(status, undefined);
    }
    assert.equal(state.changes, 1);
  } finally {
    await Promise.all([alice.unmountAsync(), bob.unmountAsync()]);
    await until(() => repository.subscriptions === 0);
    repository.close();
  }
});

test('SQLite rolls state, receipt and outbox back together', async () => {
  const repository = new BookingRepository();
  repository.seed(initial);
  repository.faults.beforeCommit = true;
  const root = await startBookingService(repository, actor('alice'), async () => { throw Error('must not notify'); });
  try {
    const report = await root.execute(cancellation, request);
    assert.deepEqual(report.result, { ok: false, error: 'StorageUnavailable' });
    assert.deepEqual(repository.read(request.id), initial);
    assert.equal(repository.receiptCount, 0);
    assert.equal(repository.pendingNotifications, 0);
  } finally { await root.unmountAsync(); repository.close(); }
});

test('unknown commit is resolved from the durable receipt; notification failure does not reverse success', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'koyuki-react-bookings-'));
  const filename = join(directory, 'bookings.sqlite');
  let repository = new BookingRepository(filename);
  repository.seed(initial);
  repository.faults.afterCommit = true;
  const root = await startBookingService(repository, actor('alice'), async () => { throw Error('mail offline'); });
  try {
    const report = await root.execute(cancellation, request);
    assert(report.result.ok && report.result.value.kind === 'replayed');
    assert.equal(report.deliveryFailures.length, 1);
    assert.equal(repository.pendingNotifications, 1);
    assert.equal(repository.receiptCount, 1);
  } finally { await root.unmountAsync(); repository.close(); }
  repository = new BookingRepository(filename);
  const delivered: Notification[] = [];
  const restarted = await startBookingService(repository, actor('alice'), async event => { delivered.push(event); });
  try {
    const report = await restarted.execute(cancellation, request);
    assert(report.result.ok && report.result.value.kind === 'replayed');
    assert.equal(report.attempt, null);
    assert.equal(delivered.length, 1);
    assert.equal(repository.pendingNotifications, 0);
    assert.equal(repository.read(request.id)!.version, 2);
    assert.equal(repository.receiptCount, 1);
  } finally {
    await restarted.unmountAsync();
    repository.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('concurrent roots share DB CAS and idempotency, while React state stays separate', async () => {
  const repository = new BookingRepository();
  repository.seed(initial);
  const ids = new Set<string>();
  const notify = async (event: Notification) => { ids.add(event.id); };
  const roots = await Promise.all([startBookingService(repository, actor('alice'), notify), startBookingService(repository, actor('alice'), notify)]);
  try {
    const reports = await Promise.all(roots.map(root => root.execute(cancellation, request)));
    assert(reports.every(report => report.result.ok));
    assert.equal(reports.filter(report => report.result.ok && report.result.value.kind === 'committed').length, 1);
    assert.equal(repository.receiptCount, 1);
    assert.equal(repository.read(request.id)!.version, 2);
    assert.equal(ids.size, 1);
  } finally {
    await Promise.all(roots.map(root => root.unmountAsync()));
    repository.close();
  }
});

test('unknown HTTP values are validated before typed dispatch', () => {
  for (const raw of [null, {}, { ...request, id: '' }, { ...request, expectedVersion: 0 }, { ...request, expectedVersion: '1' }]) {
    assert.deepEqual(parseCancelInput(raw), { ok: false, error: 'InvalidInput' });
  }
  assert.deepEqual(parseCancelInput(request), { ok: true, value: request });
});

test('real HTTP authenticates, validates input and isolates concurrent actor roots', async () => {
  const { createBookingServer } = await import('./http.js');
  const repository = new BookingRepository();
  repository.seed(initial);
  const service = createBookingServer(repository, async req => {
    // Test credentials only; production injects verified sessions/tokens.
    if (req.headers.authorization === 'Bearer alice-test') return 'alice';
    if (req.headers.authorization === 'Bearer bob-test') return 'bob';
    return null;
  }, async () => {});
  await new Promise<void>(resolve => service.server.listen(0, '127.0.0.1', resolve));
  const address = service.server.address();
  assert(address && typeof address === 'object');
  const url = `http://127.0.0.1:${address.port}/bookings/cancel`;
  async function post(actor: string | undefined, input: unknown) {
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...(actor ? { authorization: `Bearer ${actor}-test` } : {}) }, body: JSON.stringify(input) });
  }
  try {
    assert.equal((await post(undefined, request)).status, 401);
    assert.equal((await post('alice', {})).status, 400);
    assert.equal(repository.receiptCount, 0);
    const [allowed, forbidden] = await Promise.all([post('alice', request), post('bob', request)]);
    assert.equal(allowed.status, 200);
    assert.equal(forbidden.status, 403);
    assert.deepEqual(await forbidden.json(), { ok: false, error: 'Forbidden' });
    const again = await post('alice', request);
    assert.equal(again.status, 200);
    const replay = await again.json() as { ok: boolean; value: { kind: string } };
    assert(replay.ok && replay.value.kind === 'replayed');
    assert.equal(repository.receiptCount, 1);
  } finally {
    await service.close();
    await until(() => repository.subscriptions === 0);
    repository.close();
  }
});

// The use case accepts an application-owned port, without SQLite or a React root.
test('cancellation runs directly against an application port', async () => {
  let saved = 0;
  const port: CancellationRepository = {
    load: async () => ok(initial),
    lookup: () => ok({ kind: 'missing' }),
    save: async booking => { saved++; return ok({ kind: 'committed', value: booking }); },
  };
  const success = await createCancellation(port, actor('alice')).run(request);
  assert.equal(success.ok && success.value.value.kind, 'cancelled');
  assert.equal(saved, 1);
  const forbidden = await createCancellation(port, actor('bob')).run(request);
  assert.equal(forbidden.ok, false);
  assert.equal(saved, 1);
  const missing = await createCancellation({ ...port, load: async () => err('Missing') }, actor('alice')).run(request);
  assert.equal(missing.ok, false);
  assert.equal(saved, 1);
});
