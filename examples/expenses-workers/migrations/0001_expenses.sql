CREATE TABLE expenses (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL CHECK(version > 0),
  value TEXT NOT NULL CHECK(json_valid(value))
);
CREATE TABLE receipts (
  actor TEXT NOT NULL,
  request_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  expense_id TEXT NOT NULL REFERENCES expenses(id),
  expected_version INTEGER NOT NULL,
  value TEXT NOT NULL CHECK(json_valid(value)),
  events TEXT NOT NULL CHECK(json_valid(events)),
  PRIMARY KEY(actor, request_id)
);
CREATE TABLE outbox (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  delivered INTEGER NOT NULL DEFAULT 0 CHECK(delivered IN (0, 1))
);
-- One receipt INSERT is the commit boundary. All trigger writes and the INSERT
-- are atomic in SQLite/D1. A stale CAS aborts the entire statement. A duplicate
-- receipt's uniqueness violation also rolls back the tentative update/outbox.
CREATE TRIGGER commit_expense BEFORE INSERT ON receipts BEGIN
  UPDATE expenses SET version = NEW.expected_version + 1, value = NEW.value
    WHERE id = NEW.expense_id AND version = NEW.expected_version;
  SELECT CASE WHEN changes() != 1 THEN RAISE(ABORT, 'expense_conflict') END;
  INSERT INTO outbox(id, type, payload)
    SELECT json_extract(value, '$.id'), json_extract(value, '$.type'), json_extract(value, '$.payload')
    FROM json_each(NEW.events);
END;
