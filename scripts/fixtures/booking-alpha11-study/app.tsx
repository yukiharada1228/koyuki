import {createContext,useContext,useMemo} from 'react';
import {createServerRoot,defineServerOperation} from 'koyuki/react-server';
import {parsePolicy,type ActorId,type Command,type CreateInput,type ChangeInput,type CancelInput} from './model.js';
import type {Repository,Notification} from './ports.js';
import {createBookingUseCase,type BookingReport} from './use-case.js';
const Dependencies=createContext<{repository:Repository;actor:ActorId;notify:(event:Notification)=>Promise<void>;clock:()=>number}|null>(null);
export const creation=defineServerOperation<CreateInput,Promise<BookingReport>>('booking.create.v1');
export const change=defineServerOperation<ChangeInput,Promise<BookingReport>>('booking.change.v1');
export const cancellation=defineServerOperation<CancelInput,Promise<BookingReport>>('booking.cancel.v1');
function useBookingHandler(cancellationHours:number){
 const dependencies=useContext(Dependencies);if(!dependencies)throw Error('MissingBookingProvider');
 const {repository,actor,notify,clock}=dependencies;
 const policy=useMemo(()=>parsePolicy({cancellationHours}),[cancellationHours]);
 const command=useMemo(()=>createBookingUseCase(repository,actor,policy,clock),[repository,actor,policy,clock]);
 return async(input:Command):Promise<BookingReport>=>{
  const report=await command.runDetailed(input);
  // Successful business results survive ordinary delivery failures; pending outbox is retried.
  const deliveryFailures=report.result.ok?await repository.deliver(actor,notify):[];
  return {...report,deliveryFailures};
 };
}
function BookingOperations({cancellationHours}:{cancellationHours:number}){
 const handle=useBookingHandler(cancellationHours);
 return <><creation.Component onExecute={handle}/><change.Component onExecute={handle}/><cancellation.Component onExecute={handle}/></>;
}
export interface ServiceProps{repository:Repository;actor:ActorId;notify:(event:Notification)=>Promise<void>;clock:()=>number;cancellationHours:number}
export function BookingService({cancellationHours,...dependencies}:ServiceProps){
 return <Dependencies.Provider value={dependencies}><BookingOperations cancellationHours={cancellationHours}/></Dependencies.Provider>;
}
export async function startService(props:ServiceProps){const root=createServerRoot();try{await root.renderAsync(<BookingService {...props}/>);return root;}catch(e){await root.unmountAsync();throw e;}}
