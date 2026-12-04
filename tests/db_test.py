import sqlite3,pathlib
db=sqlite3.connect(':memory:')
for path in sorted(pathlib.Path('migrations').glob('*.sql')): db.executescript(path.read_text())
db.execute("INSERT INTO guests VALUES('g','hash',1)")
db.execute("INSERT INTO calendars(id,owner_id,name,theme,mode,timezone,start_date,days,relationship,per_guest,multi,created_at,expires_at) VALUES('c','g','Jamie','classic','7','UTC','2026-12-01',7,'friends',3,0,1,999999)")
try:
 db.execute("UPDATE calendars SET days=32 WHERE id='c'")
 raise AssertionError('invalid dates accepted')
except sqlite3.IntegrityError: pass
db.execute("INSERT INTO orders(id,buyer_id,calendar_id,sku,amount_cents,target_json,created_at) VALUES('o','g','c','GIFT01',199,'{}',1)")
db.execute("INSERT INTO entitlements(id,order_id,calendar_id,sku) VALUES('e','o','c','GIFT01')")
try:
 db.execute("INSERT INTO entitlements(id,order_id,calendar_id,sku) VALUES('e2','o','c','GIFT01')")
 raise AssertionError('duplicate fulfillment accepted')
except sqlite3.IntegrityError: pass
print('D1 schema and constraints smoke checks passed')