import {createContext,useContext} from 'react';
import {createServerRoot,defineServerOperation} from 'koyuki/react-server';
import type {Result} from 'koyuki/core';
import {BookingService,type ServiceProps} from './app.js';
import {bookingEvents,type Notification} from './ports.js';
import {refundForCancellation,type RefundRequest,type Refund,type RefundError} from './refund-domain.js';
export interface PaymentGateway{refund(input:RefundRequest):Promise<Result<Refund,RefundError>>}
export const refundRequested=defineServerOperation<RefundRequest,Promise<Result<Refund,RefundError>>>('booking.refund.v1');
const Payments=createContext<PaymentGateway|null>(null);
function useRefund(){const payments=useContext(Payments);if(!payments)throw Error('MissingPayments');return (input:RefundRequest)=>payments.refund(input);}
function Refunds(){const refund=useRefund();return <refundRequested.Component onExecute={refund}/>;}
function toRefundRequest(event:Notification):RefundRequest{
 return {...refundForCancellation(event),idempotencyKey:refundRequested.name+':'+event.id};
}
// Ordinary typed data: no second dispatcher or generic workflow runner.
export const refundOnCancellation={event:bookingEvents.cancelled,operation:refundRequested,input:toRefundRequest};
export async function startRefundService(props:ServiceProps,payments:PaymentGateway){
 const root=createServerRoot();
 const notify=async(event:Notification)=>{
  if(event.type===refundOnCancellation.event.type){
   const refunded=await root.execute(refundOnCancellation.operation,refundOnCancellation.input(event));
   if(!refunded.ok)throw Error(refunded.error);
  }
  await props.notify(event);
 };
 try{await root.renderAsync(<Payments.Provider value={payments}><Refunds/><BookingService {...props} notify={notify}/></Payments.Provider>);return root;}
 catch(error){await root.unmountAsync();throw error;}
}
