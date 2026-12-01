import {bookingEvents,type Notification} from './ports.js';
import type {BookingId,ActorId} from './model.js';
export interface RefundRequest{readonly idempotencyKey:string;readonly bookingId:BookingId;readonly owner:ActorId}
export interface Refund{readonly receiptId:string;readonly bookingId:BookingId;readonly owner:ActorId;readonly amount:number}
export type RefundError='PaymentUnavailable'|'PaymentMissing'|'RefundConflict';
// A committed cancellation is the only event that can request the prepaid refund.
export function refundForCancellation(event:Notification):Pick<RefundRequest,'bookingId'|'owner'>{
 if(event.type!==bookingEvents.cancelled.type||event.booking.kind!=='cancelled')throw Error('ExpectedCancelledBooking');
 return {bookingId:event.booking.id,owner:event.booking.owner};
}
