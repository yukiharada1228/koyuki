import {createContext,useContext} from 'react';
import {defineServerOperation} from 'koyuki/react-server';
import {err,type Result} from 'koyuki/core';
import {reviewRefund,type Policy,type ReviewInput,type Decision,type ReviewError} from './domain.js';

export interface Reviews {
 run(input:ReviewInput,decide:()=>Result<Decision,ReviewError>):Promise<Result<Decision,ReviewError|'InputMismatch'>>;
}
export const refundReview=defineServerOperation<ReviewInput,ReturnType<Reviews['run']>>('booking.refund-review.v1');
const Dependencies=createContext<{reviews:Reviews;role:'member'|'admin'}|null>(null);
function useReview(policy:Policy){
 const dependencies=useContext(Dependencies);
 if(!dependencies)throw Error('MissingReviewProvider');
 return async(input:ReviewInput):ReturnType<Reviews['run']>=>{
  if(dependencies.role!=='admin')return err('Forbidden');
  return dependencies.reviews.run(input,()=>reviewRefund(input,policy,dependencies.role));
 };
}
function ReviewOperation({policy}:{policy:Policy}){
 const execute=useReview(policy);
 return <refundReview.Component onExecute={execute}/>;
}
export function RefundReviewService({reviews,role,policy}:{reviews:Reviews;role:'member'|'admin';policy:Policy}){
 return <Dependencies.Provider value={{reviews,role}}><ReviewOperation policy={policy}/></Dependencies.Provider>;
}
