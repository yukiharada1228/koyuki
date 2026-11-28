import * as v from 'valibot';
const Row = v.object({ id: v.string(), type: v.string(), payload: v.string() });
/** At-least-once delivery: the receiver must deduplicate Idempotency-Key.
 * No lease/exactly-once claim. Overlapping drainers may deliver the same event.
 */
export async function deliverOutbox(db: D1Database, receiver: Fetcher): Promise<'delivered' | 'pending'> {
  try {
    const rows = await db.prepare('SELECT id, type, payload FROM outbox WHERE delivered = 0 ORDER BY rowid LIMIT 20').all();
    for (const raw of rows.results) {
      const row = v.parse(Row, raw);
      const response = await receiver.fetch('https://notifications.internal/events', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': row.id },
        body: JSON.stringify({ id: row.id, type: row.type, payload: JSON.parse(row.payload) }),
      });
      await response.body?.cancel();
      if (!response.ok) return 'pending';
      await db.prepare('UPDATE outbox SET delivered = 1 WHERE id = ?').bind(row.id).run();
    }
    const pending = await db.prepare('SELECT id FROM outbox WHERE delivered = 0 LIMIT 1').first();
    return pending ? 'pending' : 'delivered';
  } catch (cause) { console.error('Outbox remains pending', cause); return 'pending'; }
}
