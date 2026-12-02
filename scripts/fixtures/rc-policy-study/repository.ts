import {DatabaseSync} from 'node:sqlite';
import {ok,err,type Result} from 'koyuki/core';
import type {Reviews} from './app.js';
import type {ReviewInput,Decision,ReviewError} from './domain.js';

// Test adapter, not a production payment system. Receipt and outbox share one commit.
export class SqliteReviews implements Reviews {
 private readonly db:DatabaseSync;
 readonly faults={save:false,receipt:false};
 readonly metrics={lookups:0,saves:0};
 constructor(path:string){
  this.db=new DatabaseSync(path);
  this.db.exec('CREATE TABLE IF NOT EXISTS reviews(request TEXT PRIMARY KEY,input TEXT NOT NULL,booking TEXT UNIQUE NOT NULL,amount INTEGER NOT NULL,policy TEXT NOT NULL); CREATE TABLE IF NOT EXISTS outbox(request TEXT PRIMARY KEY,amount INTEGER NOT NULL,policy TEXT NOT NULL,delivered INTEGER NOT NULL DEFAULT 0);');
 }
 async run(input:ReviewInput,decide:()=>Result<Decision,ReviewError>):ReturnType<Reviews['run']>{
  this.metrics.lookups++;
  // Fixed field order: object property insertion order is not request identity.
  const encoded=JSON.stringify([input.bookingId,input.paid,input.startsAt,input.cancelledAt]);
  this.db.exec('BEGIN IMMEDIATE');
  try{
   const row=this.db.prepare('SELECT * FROM reviews WHERE request=?').get(input.requestId);
   if(row){
    this.db.exec('ROLLBACK');
    if(row.input!==encoded)return err('InputMismatch');
    if(typeof row.booking!=='string'||typeof row.amount!=='number'||typeof row.policy!=='string')throw Error('CorruptReview');
    return ok({kind:'reviewed',bookingId:row.booking,amount:row.amount,policyVersion:row.policy} satisfies Decision);
   }
   const result=decide();
   if(!result.ok){this.db.exec('ROLLBACK');return result;}
   if(this.faults.save)throw Error('SaveFailed');
   const decision=result.value;
   this.db.prepare('INSERT INTO reviews VALUES(?,?,?,?,?)').run(input.requestId,encoded,decision.bookingId,decision.amount,decision.policyVersion);
   if(this.faults.receipt)throw Error('ReceiptFailed');
   this.db.prepare('INSERT INTO outbox(request,amount,policy) VALUES(?,?,?)').run(input.requestId,decision.amount,decision.policyVersion);
   this.db.exec('COMMIT');this.metrics.saves++;
   return result;
  }catch(error){if(this.db.isTransaction)this.db.exec('ROLLBACK');throw error;}
 }
 async deliver(notify:(event:{id:string;amount:number;policyVersion:string})=>Promise<void>){
  const failures:unknown[]=[];
  for(const row of this.db.prepare('SELECT * FROM outbox WHERE delivered=0').all()){
   if(typeof row.request!=='string'||typeof row.amount!=='number'||typeof row.policy!=='string')throw Error('CorruptOutbox');
   try{await notify({id:row.request,amount:row.amount,policyVersion:row.policy});this.db.prepare('UPDATE outbox SET delivered=1 WHERE request=?').run(row.request);}
   catch(error){failures.push(error);}
  }
  return failures;
 }
 counts(){return {reviews:Number(this.db.prepare('SELECT count(*) n FROM reviews').get()?.n),pending:Number(this.db.prepare('SELECT count(*) n FROM outbox WHERE delivered=0').get()?.n)};}
 close(){this.db.close();}
}
