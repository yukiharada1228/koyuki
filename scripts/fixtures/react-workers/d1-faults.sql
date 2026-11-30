-- Only the local verifier installs these fault-injection tables/triggers.
CREATE TABLE IF NOT EXISTS fixture_receipt_faults (request_id TEXT NOT NULL, kind TEXT NOT NULL, PRIMARY KEY(request_id, kind));
CREATE TABLE IF NOT EXISTS fixture_inbox (id TEXT PRIMARY KEY, deliveries INTEGER NOT NULL DEFAULT 1);
CREATE TRIGGER IF NOT EXISTS fixture_reject_receipt AFTER INSERT ON expense_lesson_receipts
WHEN EXISTS (SELECT 1 FROM fixture_receipt_faults WHERE request_id = NEW.request_id AND kind = 'receipt') BEGIN
  SELECT RAISE(ABORT, 'injected_receipt_failure');
END;
CREATE TRIGGER IF NOT EXISTS fixture_reject_outbox BEFORE INSERT ON expense_lesson_outbox
WHEN EXISTS (SELECT 1 FROM fixture_receipt_faults WHERE request_id = NEW.request_id AND kind = 'outbox') BEGIN
  SELECT RAISE(ABORT, 'injected_outbox_failure');
END;
CREATE TRIGGER IF NOT EXISTS fixture_reject_ack BEFORE UPDATE OF delivered ON expense_lesson_outbox
WHEN EXISTS (SELECT 1 FROM fixture_receipt_faults WHERE request_id = OLD.request_id AND kind = 'ack') BEGIN
  SELECT RAISE(ABORT, 'injected_ack_failure');
END;
