import {process,withReplay,ok,type WorkflowCapture} from 'koyuki';
import {bookingWorkflow,type Loaded} from './domain.js';
import {parseCommand,type ActorId,type Command,type Policy} from './model.js';
import type {Repository} from './ports.js';
export function createBookingUseCase(repository:Repository,actor:ActorId,policy:Policy,clock:()=>number){
 return {async runDetailed(input:Command){
  // alpha.10 does not forward capture across replay and nested effect boundaries.
  // Select inside the single pure evaluation and keep all diagnostics request-local.
  const selected:{step:string;phase:'input'|'result';value:string}[]=[];
  const capture:WorkflowCapture<string,string>={
   input:(value,step)=>{
    const raw=value&&typeof value==='object'&&'input'in value?value.input:value;
    const parsed=parseCommand(raw);
    const chosen=parsed.ok?parsed.value.operation+'@v'+parsed.value.expectedVersion:typeof value;
    selected.push({step,phase:'input',value:chosen});return chosen;
   },
   result:(result,step)=>{const status=result.ok?'ok':typeof result.error==='string'?result.error:'error';selected.push({step,phase:'result',value:status});return status;}
  };
  const decision={runDetailed:async(context:Loaded)=>({...bookingWorkflow.inspect(context,capture),plan:null})};
  const command=process<Command>().effect('booking.load',async(input:Command)=>{
   const loaded=await repository.load(input);
   return loaded.ok?ok({current:loaded.value,input,actor,policy,now:clock()}):loaded;
  })
   .effect('booking.decide',decision,(context,booking)=>({input:context.input,booking}))
   .effect('booking.save',context=>repository.save(context.booking,context.input,actor));
  const captured={run:command.run,runDetailed:(value:Command)=>command.runDetailed(value,capture)};
  const replay=withReplay(captured,{lookup:value=>repository.lookup(value,actor),resolveAfter:error=>error==='Conflict'||error==='AlreadyExists'||error==='AlreadyCancelled'||error==='StorageUnavailable'});
  const report=await replay.runDetailed(input);
  return {...report,selected};
 }};
}
export type BookingReport=Awaited<ReturnType<ReturnType<typeof createBookingUseCase>['runDetailed']>> & {readonly deliveryFailures:readonly unknown[]};
