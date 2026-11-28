-- Local demo data only; run after migrations. Never resets existing records.
INSERT INTO expenses(id,version,value) VALUES('demo-expense',1,
'{"id":"demo-expense","owner":"employee","manager":"manager","amount":1200,"purpose":"Travel","version":1,"kind":"draft"}');
