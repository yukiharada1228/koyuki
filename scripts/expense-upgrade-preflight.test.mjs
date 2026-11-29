import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const schema = readFileSync(new URL('examples/expenses-workers/migrations/0001_expenses.sql', root), 'utf8');
const queries = readFileSync(new URL('examples/expenses-workers/upgrade/preflight.sql', root), 'utf8')
  .split(';').filter(query => query.trim());
function inventory(db) { return queries.map(query => db.prepare(query).all().map(row => ({ ...row }))); }
test('upgrade inventory distinguishes old states and detects inconsistent identity/version without writes', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(schema);
    const insert = db.prepare('INSERT INTO expenses(id, version, value) VALUES (?, ?, ?)');
    for (const [id, state] of Object.entries({
      oldSubmitted: { kind: 'submitted' }, oldApproved: { kind: 'approved', approvedBy: 'manager' },
      newSubmitted: { kind: 'submitted', route: { kind: 'manager-only' } },
      newApproved: { kind: 'approved', approvedBy: 'manager', approval: { kind: 'manager-only' } },
      intermediate: { kind: 'manager-approved', managerApprovedBy: 'manager', financeApprover: 'finance' },
    })) insert.run(id, 1, JSON.stringify({ id, version: 1, ...state }));
    insert.run('corrupt', 2, JSON.stringify({ id: 'different', version: 1, kind: 'draft' }));
    const before = db.prepare('SELECT * FROM expenses ORDER BY id').all();
    const changes = db.prepare('SELECT total_changes() AS n').get().n;
    db.exec('PRAGMA query_only = ON');
    const result = inventory(db);
    assert.deepEqual(result[0], [
      { kind: 'legacy-approved', rows: 1 }, { kind: 'legacy-submitted', rows: 1 },
      { kind: 'other-approved', rows: 1 }, { kind: 'other-draft', rows: 1 },
      { kind: 'other-manager-approved', rows: 1 }, { kind: 'other-submitted', rows: 1 },
    ]);
    assert.deepEqual(result[1], [{ inconsistent_expense_rows: 1 }]);
    assert.deepEqual(db.prepare('SELECT * FROM expenses ORDER BY id').all(), before);
    assert.equal(db.prepare('SELECT total_changes() AS n').get().n, changes);
  } finally { db.close(); }
});
test('upgrade inventory retains versioned receipt/event counts and delivery status', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(schema);
    db.prepare('INSERT INTO expenses VALUES (?, ?, ?)').run('e', 1, JSON.stringify({ id: 'e', version: 1, kind: 'draft' }));
    const insert = db.prepare('INSERT INTO receipts VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    insert.run('actor', 'old', 'expense.submit.v1', 'original', 'e', 1,
      JSON.stringify({ id: 'e', version: 2, kind: 'submitted' }),
      JSON.stringify([{ id: 'old-event', type: 'expense.changed.v1', payload: { id: 'e' } }]));
    insert.run('actor', 'new', 'expense.approve.v2', 'new', 'e', 2,
      JSON.stringify({ id: 'e', version: 3, kind: 'approved' }),
      JSON.stringify([{ id: 'new-event', type: 'expense.changed.v2', payload: { id: 'e' } }]));
    db.prepare('UPDATE outbox SET delivered = 1 WHERE id = ?').run('old-event');
    const receipts = db.prepare('SELECT * FROM receipts ORDER BY request_id').all();
    const events = db.prepare('SELECT * FROM outbox ORDER BY id').all();
    db.exec('PRAGMA query_only = ON');
    const result = inventory(db);
    assert.deepEqual(result[2], [{ operation: 'expense.approve.v2', receipts: 1 }, { operation: 'expense.submit.v1', receipts: 1 }]);
    assert.deepEqual(result[3], [{ type: 'expense.changed.v1', delivered: 1, events: 1 }, { type: 'expense.changed.v2', delivered: 0, events: 1 }]);
    assert.deepEqual(db.prepare('SELECT * FROM receipts ORDER BY request_id').all(), receipts);
    assert.deepEqual(db.prepare('SELECT * FROM outbox ORDER BY id').all(), events);
  } finally { db.close(); }
});
test('missing tables are failures rather than an empty successful inventory', () => {
  const db = new DatabaseSync(':memory:');
  try { assert.throws(() => inventory(db), /no such table/); } finally { db.close(); }
});
