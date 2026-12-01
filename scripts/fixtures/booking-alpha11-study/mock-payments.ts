import {DatabaseSync} from 'node:sqlite';
import {ok,err,type Result} from 'koyuki/core';
import type {BookingId,ActorId} from './model.js';
import {parseActor,parseBookingId} from './model.js';
import type {RefundRequest,Refund,RefundError} from './refund-domain.js';
import type {PaymentGateway} from './refund.js';
// A separate persistent provider simulator. No real payments or network calls.
export class MockPayments implements PaymentGateway{
 private db:DatabaseSync;
 readonly faults={unavailable:false,afterRefund:false};
 readonly metrics={attempts:0,effects:0};
 constructor(filename:string){this.db=new DatabaseSync(filename);this.db.exec(`PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS payments(booking_id TEXT PRIMARY KEY,owner TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0));
 CREATE TABLE IF NOT EXISTS refunds(request_key TEXT PRIMARY KEY,booking_id TEXT UNIQUE NOT NULL,owner TEXT NOT NULL,amount INTEGER NOT NULL,receipt_id TEXT NOT NULL);`);}
 charge(id:BookingId,owner:ActorId,amount:number){if(!Number.isSafeInteger(amount)||amount<=0)throw Error('InvalidPaymentAmount');this.db.prepare('INSERT INTO payments VALUES(?,?,?)').run(id,owner,amount);}
 private decode(row:Record<string,unknown>):Refund{
  const actor=parseActor(row.owner);const id=parseBookingId(row.booking_id);
  if(!actor.ok||!id.ok||typeof row.amount!=='number'||!Number.isSafeInteger(row.amount)||row.amount<=0||typeof row.receipt_id!=='string')throw Error('CorruptRefund');
  return {bookingId:id.value,owner:actor.value,amount:row.amount,receiptId:row.receipt_id};
 }
 async refund(input:RefundRequest):Promise<Result<Refund,RefundError>>{
  this.metrics.attempts++;if(this.faults.unavailable)return err('PaymentUnavailable');
  let begun=false;
  try{
   this.db.exec('BEGIN IMMEDIATE');begun=true;
   const previous=this.db.prepare('SELECT * FROM refunds WHERE request_key=?').get(input.idempotencyKey);
   if(previous){this.db.exec('ROLLBACK');begun=false;const refund=this.decode(previous);return refund.bookingId===input.bookingId&&refund.owner===input.owner?ok(refund):err('RefundConflict');}
   const payment=this.db.prepare('SELECT * FROM payments WHERE booking_id=?').get(input.bookingId);
   if(!payment||payment.owner!==input.owner){this.db.exec('ROLLBACK');begun=false;return err('PaymentMissing');}
   if(this.db.prepare('SELECT 1 FROM refunds WHERE booking_id=?').get(input.bookingId)){this.db.exec('ROLLBACK');begun=false;return err('RefundConflict');}
   if(typeof payment.amount!=='number'||!Number.isSafeInteger(payment.amount)||payment.amount<=0)throw Error('CorruptPayment');
   const refund:Refund={receiptId:'mock:'+input.idempotencyKey,bookingId:input.bookingId,owner:input.owner,amount:payment.amount};
   this.db.prepare('INSERT INTO refunds VALUES(?,?,?,?,?)').run(input.idempotencyKey,refund.bookingId,refund.owner,refund.amount,refund.receiptId);
   this.db.exec('COMMIT');begun=false;this.metrics.effects++;
   if(this.faults.afterRefund)throw Error('PaymentResponseLost');
   return ok(refund);
  }catch(error){if(begun)this.db.exec('ROLLBACK');throw error;}
 }
 count(){return Number(this.db.prepare('SELECT count(*) AS n FROM refunds').get()?.n);}
 close(){this.db.close();}
}
