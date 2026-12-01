import {DatabaseSync} from 'node:sqlite';
import {ok,err,type Result,type Execution,type Receipt} from 'koyuki';
import {parseBooking,type Booking,type BookingId,type Command,type ActorId} from './model.js';
import {bookingEvents,type Repository,type StorageError,type Notification} from './ports.js';
const fingerprint=(input:Command)=>JSON.stringify(input.operation==='cancel'?[input.operation,input.id,input.expectedVersion]:[input.operation,input.id,input.expectedVersion,input.title,input.room,input.startsAt]);
function stored(raw:unknown):Booking {const r=parseBooking(raw);if(!r.ok)throw Error('CorruptStoredBooking');return r.value;}
function eventType(input:Command):Notification['type'] {return input.operation==='create'?bookingEvents.created.type:input.operation==='change'?bookingEvents.changed.type:bookingEvents.cancelled.type;}
function parseNotification(raw:unknown):Notification {
 if(!raw||typeof raw!=='object'||!('id'in raw)||typeof raw.id!=='string'||!('type'in raw)||!('booking'in raw))throw Error('CorruptStoredNotification');
 if(raw.type!==bookingEvents.created.type&&raw.type!==bookingEvents.changed.type&&raw.type!==bookingEvents.cancelled.type)throw Error('CorruptStoredNotification');
 return {id:raw.id,type:raw.type,booking:stored(raw.booking)};
}
/** Application adapter: SQLite, not React or Effect, provides atomicity and CAS. */
export class SqliteBookings implements Repository {
 private db:DatabaseSync;
 readonly faults={save:false,receipt:false,afterCommit:false,ack:false};
 readonly metrics={loads:0,lookups:0,saveAttempts:0,commits:0,rollbacks:0};
 constructor(filename:string){this.db=new DatabaseSync(filename);this.db.exec(`PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS bookings(id TEXT PRIMARY KEY, owner TEXT NOT NULL,title TEXT NOT NULL,room TEXT NOT NULL,startsAt INTEGER NOT NULL,kind TEXT NOT NULL,version INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS receipts(actor TEXT NOT NULL,request_id TEXT NOT NULL,fingerprint TEXT NOT NULL,value TEXT NOT NULL,PRIMARY KEY(actor,request_id));
 CREATE TABLE IF NOT EXISTS outbox(id TEXT PRIMARY KEY,actor TEXT NOT NULL,body TEXT NOT NULL,delivered INTEGER NOT NULL DEFAULT 0);`);}
 read(id:BookingId):Booking|null {const row=this.db.prepare('SELECT * FROM bookings WHERE id=?').get(id);return row?stored(row):null;}
 async load(input:Command):Promise<Result<Booking|null,never>> {this.metrics.loads++;return ok(this.read(input.id));}
 lookup(input:Command,actor:ActorId):Result<Receipt<Booking>,'IdempotencyConflict'> {
  this.metrics.lookups++;const row=this.db.prepare('SELECT * FROM receipts WHERE actor=? AND request_id=?').get(actor,input.requestId);
  if(!row)return ok({kind:'missing'});
  if(row.fingerprint!==fingerprint(input))return err('IdempotencyConflict');
  const value=stored(JSON.parse(String(row.value)));
  if(value.id!==input.id||value.owner!==actor||value.version!==input.expectedVersion+1||value.kind!==(input.operation==='cancel'?'cancelled':'booked'))throw Error('CorruptStoredReceipt');
  return ok({kind:'found',value});
 }
 async save(value:Booking,input:Command,actor:ActorId):Promise<Result<Execution<Booking>,StorageError>> {
  this.metrics.saveAttempts++;
  if(value.id!==input.id||value.owner!==actor||value.version!==input.expectedVersion+1||value.kind!==(input.operation==='cancel'?'cancelled':'booked'))throw Error('InvalidChange');
  if(this.faults.save)return err('StorageUnavailable');
  let begun=false;
  try{
   this.db.exec('BEGIN IMMEDIATE');begun=true;
   const receipt=this.lookup(input,actor);
   if(!receipt.ok){this.db.exec('ROLLBACK');return receipt;}
   if(receipt.value.kind==='found'){this.db.exec('ROLLBACK');return ok({kind:'replayed',value:receipt.value.value});}
   const r=input.operation==='create'?this.db.prepare('INSERT OR IGNORE INTO bookings VALUES(?,?,?,?,?,?,?)').run(value.id,actor,value.title,value.room,value.startsAt,value.kind,value.version):this.db.prepare("UPDATE bookings SET title=?,room=?,startsAt=?,kind=?,version=? WHERE id=? AND owner=? AND kind='booked' AND version=?").run(value.title,value.room,value.startsAt,value.kind,value.version,input.id,actor,input.expectedVersion);
   if(r.changes!==1){this.db.exec('ROLLBACK');return err('Conflict');}
   // Inject a real SQLite failure at the receipt write boundary, after the state update.
   if(this.faults.receipt)this.db.prepare('INSERT INTO receipts(nonexistent) VALUES(1)').run();
   this.db.prepare('INSERT INTO receipts VALUES(?,?,?,?)').run(actor,input.requestId,fingerprint(input),JSON.stringify(value));
   const event:Notification={id:JSON.stringify([actor,input.requestId]),type:eventType(input),booking:value};
   this.db.prepare('INSERT INTO outbox(id,actor,body) VALUES(?,?,?)').run(event.id,actor,JSON.stringify(event));
   this.db.exec('COMMIT');begun=false;this.metrics.commits++;
  }catch{if(begun){this.db.exec('ROLLBACK');this.metrics.rollbacks++;}return err('StorageUnavailable');}
  return this.faults.afterCommit?err('StorageUnavailable'):ok({kind:'committed',value});
 }
 async deliver(actor:ActorId,notify:(event:Notification)=>Promise<void>):Promise<readonly unknown[]> {
  const failures:unknown[]=[];
  for(const row of this.db.prepare('SELECT id,body FROM outbox WHERE actor=? AND delivered=0').all(actor)){
   try{const event=parseNotification(JSON.parse(String(row.body)));if(event.id!==row.id||event.booking.owner!==actor)throw Error('CorruptStoredNotification');
    await notify(event);if(this.faults.ack)throw Error('AckUnavailable');this.db.prepare('UPDATE outbox SET delivered=1 WHERE id=?').run(event.id);
   }catch(e){failures.push(e);}
  }return failures;
 }
 counts(){const count=(table:string)=>{const row=this.db.prepare('SELECT count(*) AS n FROM '+table).get();return Number(row?.n);};return {bookings:count('bookings'),receipts:count('receipts'),outbox:count('outbox'),pending:Number(this.db.prepare('SELECT count(*) AS n FROM outbox WHERE delivered=0').get()?.n)};}
 close(){this.db.close();}
}
