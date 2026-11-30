CREATE TABLE IF NOT EXISTS expense_lesson_expenses (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL CHECK(version > 0 AND version <= 9007199254740991),
  value TEXT NOT NULL CHECK(json_valid(value))
);
CREATE TABLE IF NOT EXISTS expense_lesson_receipts (
  request_id TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL,
  expense_id TEXT NOT NULL REFERENCES expense_lesson_expenses(id),
  expected_version INTEGER NOT NULL CHECK(expected_version > 0),
  value TEXT NOT NULL CHECK(json_valid(value)),
  event_id TEXT NOT NULL,
  event_payload TEXT NOT NULL CHECK(json_valid(event_payload))
);
CREATE TABLE IF NOT EXISTS expense_lesson_outbox (
  request_id TEXT PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  delivered INTEGER NOT NULL DEFAULT 0 CHECK(delivered IN (0, 1))
);
-- One receipt INSERT is the write boundary. SQLite/D1 rolls back the statement,
-- including all trigger writes, if CAS, outbox or receipt constraints fail.
CREATE TRIGGER IF NOT EXISTS expense_lesson_commit BEFORE INSERT ON expense_lesson_receipts BEGIN
  SELECT CASE WHEN json_extract(NEW.value, '$.id') != NEW.expense_id
    OR json_extract(NEW.value, '$.version') != NEW.expected_version + 1
    THEN RAISE(ABORT, 'expense_invalid_change') END;
  UPDATE expense_lesson_expenses SET version = NEW.expected_version + 1, value = NEW.value
    WHERE id = NEW.expense_id AND version = NEW.expected_version;
  SELECT CASE WHEN changes() != 1 THEN RAISE(ABORT, 'expense_conflict') END;
  INSERT INTO expense_lesson_outbox(request_id, id, payload)
    VALUES (NEW.request_id, NEW.event_id, NEW.event_payload);
END;
