import {ok,err,type Result} from 'koyuki/core';

export type Policy = Readonly<{version:string; fullRefundHours:number; partialRefundHours:number; partialPercent:number}>;
export type ReviewInput = Readonly<{requestId:string; bookingId:string; paid:number; startsAt:number; cancelledAt:number}>;
export type Decision = Readonly<{kind:'reviewed'; bookingId:string; amount:number; policyVersion:string}>;
export type ReviewError = 'Forbidden'|'InvalidPayment'|'InvalidPolicy'|'InvalidTime';

// Pure calculation: no React, database, clock reads or payment effects.
export function reviewRefund(input:ReviewInput,policy:Policy,role:'member'|'admin'):Result<Decision,ReviewError>{
 if(role!=='admin')return err('Forbidden');
 if(!Number.isSafeInteger(input.paid)||input.paid<=0)return err('InvalidPayment');
 if(!policy.version.trim()||!Number.isFinite(policy.fullRefundHours)||!Number.isFinite(policy.partialRefundHours)||policy.partialRefundHours<0||policy.fullRefundHours<policy.partialRefundHours||!Number.isInteger(policy.partialPercent)||policy.partialPercent<0||policy.partialPercent>100)return err('InvalidPolicy');
 if(!Number.isSafeInteger(input.startsAt)||!Number.isSafeInteger(input.cancelledAt)||input.startsAt<0||input.cancelledAt<0)return err('InvalidTime');
 const hours=(input.startsAt-input.cancelledAt)/3600000;
 const percent=hours>=policy.fullRefundHours?100:hours>=policy.partialRefundHours?policy.partialPercent:0;
 // Division first avoids exceeding safe integer range during multiplication.
 const amount=Math.floor(input.paid/100)*percent+Math.floor((input.paid%100)*percent/100);
 return ok({kind:'reviewed',bookingId:input.bookingId,amount,policyVersion:policy.version});
}
