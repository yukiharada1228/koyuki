-- Read-only inventory. Run against a backup/copy first. This is not a migration.
-- Missing tables or malformed JSON are failures: do not interpret them as empty.
SELECT kind, count(*) AS rows FROM (
  SELECT CASE
    WHEN json_extract(value, '$.kind') = 'submitted' AND json_type(value, '$.route') IS NULL THEN 'legacy-submitted'
    WHEN json_extract(value, '$.kind') = 'approved' AND json_type(value, '$.approval') IS NULL THEN 'legacy-approved'
    ELSE 'other-' || coalesce(json_extract(value, '$.kind'), 'unknown')
  END AS kind FROM expenses
) GROUP BY kind ORDER BY kind;
SELECT count(*) AS inconsistent_expense_rows FROM expenses
WHERE json_extract(value, '$.id') IS NOT id
   OR json_extract(value, '$.version') IS NOT version;
SELECT operation, count(*) AS receipts FROM receipts GROUP BY operation ORDER BY operation;
SELECT type, delivered, count(*) AS events FROM outbox GROUP BY type, delivered ORDER BY type, delivered;
