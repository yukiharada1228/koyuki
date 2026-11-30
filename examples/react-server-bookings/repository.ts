import { DatabaseSync } from 'node:sqlite';
import { ok, err, type Result, type Execution, type Receipt } from 'koyuki';
import { parseBooking, type Booking, type CancelInput, type BookingId, type ActorId } from './model.js';
import type { BookingServiceRepository, StorageError, Notification } from './ports.js';
export type { StorageError, Notification } from './ports.js';

function storedBooking(raw: unknown): Booking {
  const parsed = parseBooking(raw);
  if (!parsed.ok) throw new Error('CorruptStoredBooking');
  return parsed.value;
}
function storedNotification(raw: unknown): Notification {
  if (!raw || typeof raw !== 'object' || !('id' in raw) || typeof raw.id !== 'string' || !raw.id ||
      !('type' in raw) || raw.type !== 'booking.cancelled' || !('booking' in raw)) throw new Error('CorruptStoredNotification');
  return { id: raw.id, type: raw.type, booking: storedBooking(raw.booking) };
}

/** SQLite owns CAS and the atomic state + receipt + outbox commit. */
export class BookingRepository implements BookingServiceRepository {
  private readonly db: DatabaseSync;
  private listeners = new Set<() => void>();
  readonly faults = { beforeCommit: false, afterCommit: false };
  constructor(filename: string = ':memory:') {
    this.db = new DatabaseSync(filename);
    this.db.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS bookings(id TEXT PRIMARY KEY, owner TEXT NOT NULL, kind TEXT NOT NULL, version INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS receipts(actor TEXT NOT NULL, request_id TEXT NOT NULL, fingerprint TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(actor,request_id));
      CREATE TABLE IF NOT EXISTS outbox(id TEXT PRIMARY KEY, body TEXT NOT NULL, delivered INTEGER NOT NULL DEFAULT 0);`);
  }
  seed(booking: Booking) {
    this.db.prepare('INSERT INTO bookings VALUES(?,?,?,?)').run(booking.id, booking.owner, booking.kind, booking.version);
  }
  list(owner: ActorId): readonly Booking[] {
    return this.db.prepare('SELECT * FROM bookings WHERE owner=? ORDER BY rowid DESC').all(owner)
      .map(storedBooking);
  }
  async create(booking: Booking): Promise<Result<Booking, 'Conflict'>> {
    // Demo IDs encode [room, date, time, title, uniqueId]; occupancy and insert are atomic.
    const slot: unknown = JSON.parse(booking.id);
    if (!Array.isArray(slot)) throw new Error('InvalidBookingSlot');
    const room: unknown = slot[0], date: unknown = slot[1], time: unknown = slot[2];
    if (typeof room !== 'string' || typeof date !== 'string' || typeof time !== 'string') throw new Error('InvalidBookingSlot');
    const result = this.db.prepare(`INSERT OR IGNORE INTO bookings
      SELECT ?,?,?,? WHERE NOT EXISTS (
        SELECT 1 FROM bookings WHERE kind='booked'
        AND json_extract(CASE WHEN json_valid(id) THEN id ELSE '[]' END, '$[0]')=?
        AND json_extract(CASE WHEN json_valid(id) THEN id ELSE '[]' END, '$[1]')=?
        AND json_extract(CASE WHEN json_valid(id) THEN id ELSE '[]' END, '$[2]')=?)`)
      .run(booking.id, booking.owner, booking.kind, booking.version, room, date, time);
    return result.changes === 1 ? ok(booking) : err('Conflict');
  }
  read(id: BookingId): Booking | undefined {
    const row = this.db.prepare('SELECT * FROM bookings WHERE id=?').get(id);
    return row ? storedBooking(row) : undefined;
  }
  async load(input: CancelInput): Promise<Result<Booking, 'Missing'>> {
    const booking = this.read(input.id);
    return booking ? ok(booking) : err('Missing');
  }
  lookup(input: CancelInput, actor: ActorId): Result<Receipt<Booking>, 'IdempotencyConflict'> {
    const row = this.db.prepare('SELECT * FROM receipts WHERE actor=? AND request_id=?').get(actor, input.requestId);
    if (!row) return ok({ kind: 'missing' });
    if (row.fingerprint !== JSON.stringify([input.id, input.expectedVersion])) return err('IdempotencyConflict');
    const value = storedBooking(JSON.parse(String(row.value)));
    if (value.id !== input.id || value.owner !== actor || value.kind !== 'cancelled' || value.version !== input.expectedVersion + 1)
      throw new Error('CorruptStoredReceipt');
    return ok({ kind: 'found', value });
  }
  async save(booking: Booking, input: CancelInput, actor: ActorId): Promise<Result<Execution<Booking>, StorageError>> {
    if (booking.id !== input.id || booking.owner !== actor || booking.kind !== 'cancelled' || booking.version !== input.expectedVersion + 1)
      throw new Error('InvalidBookingChange');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const receipt = this.lookup(input, actor);
      if (!receipt.ok) { this.db.exec('ROLLBACK'); return receipt; }
      if (receipt.value.kind === 'found') {
        this.db.exec('ROLLBACK');
        return ok({ kind: 'replayed', value: receipt.value.value });
      }
      const updated = this.db.prepare("UPDATE bookings SET kind=?,version=? WHERE id=? AND owner=? AND version=? AND kind='booked'")
        .run(booking.kind, booking.version, input.id, actor, input.expectedVersion);
      if (updated.changes !== 1) { this.db.exec('ROLLBACK'); return err('Conflict'); }
      this.db.prepare('INSERT INTO receipts VALUES(?,?,?,?)').run(actor, input.requestId, JSON.stringify([input.id, input.expectedVersion]), JSON.stringify(booking));
      const event: Notification = { id: JSON.stringify([actor, input.requestId]), type: 'booking.cancelled', booking };
      this.db.prepare('INSERT INTO outbox(id,body) VALUES(?,?)').run(event.id, JSON.stringify(event));
      if (this.faults.beforeCommit) throw new Error('Injected failure before commit');
      this.db.exec('COMMIT');
    } catch {
      this.db.exec('ROLLBACK');
      return err('StorageUnavailable');
    }
    for (const listener of this.listeners) { try { listener(); } catch { /* observers do not alter a commit */ } }
    if (this.faults.afterCommit) return err('StorageUnavailable');
    return ok({ kind: 'committed', value: booking });
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  get subscriptions() { return this.listeners.size; }
  get pendingNotifications() { return Number(this.db.prepare('SELECT count(*) AS n FROM outbox WHERE delivered=0').get()!.n); }
  get receiptCount() { return Number(this.db.prepare('SELECT count(*) AS n FROM receipts').get()!.n); }
  /** At-least-once delivery: destinations must deduplicate by event.id. */
  async deliver(notify: (event: Notification) => Promise<void>): Promise<readonly unknown[]> {
    const failures: unknown[] = [];
    const rows = this.db.prepare('SELECT id,body FROM outbox WHERE delivered=0').all();
    for (const row of rows) {
      try {
        const notification = storedNotification(JSON.parse(String(row.body)));
        if (notification.id !== row.id || notification.booking.kind !== 'cancelled') throw new Error('CorruptStoredNotification');
        await notify(notification);
        this.db.prepare('UPDATE outbox SET delivered=1 WHERE id=?').run(row.id!);
      } catch (error) { failures.push(error); }
    }
    return failures;
  }
  close() { this.db.close(); }
}
