import {process,withReplay,ok,type WorkflowCapture} from 'koyuki';
import {bookingWorkflow,type Loaded} from './domain.js';
import {parseCommand,type ActorId,type Command,type Policy,type ActorRole} from './model.js';
import type {Repository} from './ports.js';
export function createBookingUseCase(repository:Repository,actor:ActorId,policy:Policy,clock:()=>number,actorRole:ActorRole='member'){

  const capture:WorkflowCapture<string,string>={
   includeNested:true,
   input:value=>{
    const raw=value&&typeof value==='object'&&'input'in value?value.input:value;
    const parsed=parseCommand(raw);
    return parsed.ok?parsed.value.operation+'@v'+parsed.value.expectedVersion:typeof value;
   },
   result:result=>result.ok?'ok':typeof result.error==='string'?result.error:'error'
  };
  const decision=process<Loaded>().through(bookingWorkflow);
  const command=process<Command>().effect('booking.load',async(input:Command)=>{
   const loaded=await repository.load(input);
   return loaded.ok?ok({current:loaded.value,input,actor,actorRole,policy,now:clock()}):loaded;
  })
   .effect('booking.decide',decision,(context,booking)=>({input:context.input,booking}))
   .effect('booking.save',context=>repository.save(context.booking,context.input,actor));
  const replay=withReplay(command,{lookup:value=>repository.lookup(value,actor),resolveAfter:error=>error==='Conflict'||error==='AlreadyExists'||error==='AlreadyCancelled'||error==='StorageUnavailable'});
  return {runDetailed:(input:Command)=>replay.runDetailed(input,capture)};
}

export type BookingReport=Awaited<ReturnType<ReturnType<typeof createBookingUseCase>['runDetailed']>> & {readonly deliveryFailures:readonly unknown[]};
