CREATE TABLE inbox(id TEXT PRIMARY KEY, content TEXT NOT NULL CHECK(json_valid(content)));
-- The receiver's business effect is a durable notification record, not email.
CREATE TABLE notifications(event_id TEXT PRIMARY KEY REFERENCES inbox(id), expense_id TEXT NOT NULL, state TEXT NOT NULL);
CREATE TRIGGER record_notification AFTER INSERT ON inbox BEGIN
  INSERT INTO notifications(event_id,expense_id,state)
  VALUES(NEW.id,json_extract(NEW.content,'$.payload.id'),json_extract(NEW.content,'$.payload.kind'));
END;
