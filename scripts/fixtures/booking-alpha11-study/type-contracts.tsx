import {createServerRoot,defineServerOperation} from 'koyuki/react-server';
import {workflow,ok,type Result} from 'koyuki/core';
import {creation,change,cancellation,BookingService} from './app.js';
import type {ActorId,BookingId,CreateInput,ChangeInput,CancelInput} from './model.js';
import {refundRequested} from './refund.js';
import type {Repository} from './ports.js';
export function checkTypes(root:ReturnType<typeof createServerRoot>,input:CreateInput,edit:ChangeInput,cancel:CancelInput,actor:ActorId,id:BookingId,repository:Repository){
 if(false){
  // @ts-expect-error actor and booking IDs are different roles
  const bad:BookingId=actor;void bad;
  // @ts-expect-error refund requests retain the booking ID brand
  root.execute(refundRequested,{idempotencyKey:'key',bookingId:actor,owner:actor});
  // @ts-expect-error refund operation input is not a notification
  root.execute(refundRequested,{type:'booking.cancelled'});
  // @ts-expect-error roles are a closed business union
  <BookingService repository={repository} actor={actor} actorRole="superuser" notify={async()=>{}} clock={Date.now} cancellationHours={24}/>;
  // @ts-expect-error actor cannot enter booking-ID input
  root.execute(creation,{...input,id:actor});
  // @ts-expect-error booking ID cannot enter actor props
  <BookingService repository={repository} actor={id} notify={async()=>{}} clock={Date.now} cancellationHours={24}/>;
  // @ts-expect-error operation's expected input is retained
  root.execute(creation,cancel);
  // @ts-expect-error raw strings cannot bypass parsing
  root.execute(cancellation,{...cancel,id:'unvalidated'});
  // @ts-expect-error JSX handlers cannot return an incompatible success value
  <creation.Component onExecute={async()=>42}/>;
  const first=workflow('number',(n:number)=>ok(n));
  // @ts-expect-error function connection must accept the preceding success type
  first.then('string',(s:string)=>ok(s));
  const op=defineServerOperation<number,Result<number,'Denied'>>('type-check-only');
  // @ts-expect-error typed input is not string
  root.execute(op,'wrong');
 }
 return [root.execute(creation,input),root.execute(change,edit),root.execute(cancellation,cancel)];
}
