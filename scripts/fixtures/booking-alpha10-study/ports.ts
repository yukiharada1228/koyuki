import type {Result,Execution,Receipt} from 'koyuki';
import type {Booking,Command,ActorId} from './model.js';
export type StorageError='Conflict'|'IdempotencyConflict'|'StorageUnavailable';
export type Notification=Readonly<{id:string;type:'booking.created'|'booking.changed'|'booking.cancelled';booking:Booking}>;
export interface Repository {
 load(input:Command):Promise<Result<Booking|null,never>>;
 lookup(input:Command,actor:ActorId):Result<Receipt<Booking>,'IdempotencyConflict'>;
 save(booking:Booking,input:Command,actor:ActorId):Promise<Result<Execution<Booking>,StorageError>>;
 deliver(actor:ActorId,notify:(event:Notification)=>Promise<void>):Promise<readonly unknown[]>;
}
