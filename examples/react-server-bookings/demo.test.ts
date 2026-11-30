import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startDemo } from './demo-server.js';
import { parseBookings } from './model.js';
function bookings(raw: unknown) { const result = parseBookings(raw); assert.ok(result.ok); return result.value; }

test('demo HTTP persists bookings, rejects occupied slots and replays cancellation', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'koyuki-demo-'));
  const database = join(directory, 'bookings.sqlite');
  let app = await startDemo(0, database);
  let base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
  const post = (path: string, value: unknown) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) });
  try {
    assert.match(await (await fetch(base)).text(), /余白/);
    const input = { room: '青葉', date: '2030-12-01', time: '09:00', title: 'レビュー' };
    assert.equal((await post('/api/bookings', { ...input, date: '2030-02-31' })).status, 400);
    const responses = await Promise.all([post('/api/bookings', input), post('/api/bookings', { ...input, title: '別の予約' })]);
    assert.deepEqual(responses.map(r => r.status).sort(), [201, 409]);
    const booking = bookings(await (await fetch(base + '/api/bookings')).json()).find(b => JSON.parse(b.id)[1] === input.date)!;
    assert.ok(booking);
    const cancellation = { id: booking.id, requestId: 'demo-cancel', expectedVersion: 1 };
    const first = await (await post('/api/cancel', cancellation)).json();
    assert.equal(first.result.value.kind, 'committed');
    const replay = await (await post('/api/cancel', cancellation)).json();
    assert.equal(replay.result.value.kind, 'replayed');
    assert.equal((await post('/api/bookings', input)).status, 201);
    const foreignOrigin = await fetch(base + '/api/bookings', { method: 'POST', headers: { origin: 'https://example.com', 'content-type': 'application/json' }, body: JSON.stringify(input) });
    assert.equal(foreignOrigin.status, 403);
    await app.close();
    app = await startDemo(0, database);
    base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
    const persisted = bookings(await (await fetch(base + '/api/bookings')).json());
    assert.equal(persisted.find(b => b.id === booking.id)?.kind, 'cancelled');
    assert.equal(persisted.filter(b => JSON.parse(b.id)[1] === input.date).length, 2);
  } finally { await app.close(); rmSync(directory, { recursive: true, force: true }); }
});
