import {test} from 'node:test';import assert from 'node:assert/strict';
import {bookingWorkflow,authorize,validate,evolve,type Loaded} from './domain.js';
import {parseCommand,parseActor} from './model.js';
import {actor,createInput,changeInput,cancelInput,now} from './fixtures.js';
const input=createInput();const loaded:Loaded={current:null,input,actor:actor(),policy:{cancellationHours:24},now};
test('pure functions execute without a React root or database',()=>{
 const a=authorize(loaded);assert(a.ok);const v=validate(a.value);assert(v.ok);const created=evolve(v.value);assert(created.ok);assert.equal(created.value.version,1);
 const original=JSON.stringify(created.value);const changed=bookingWorkflow.run({...loaded,current:created.value,input:changeInput()});assert(changed.ok);assert.equal(changed.value.title,'Revised');assert.equal(changed.value.version,2);assert.equal(JSON.stringify(created.value),original);
 const cancelled=bookingWorkflow.run({...loaded,current:created.value,input:cancelInput()});assert(cancelled.ok);assert.equal(cancelled.value.kind,'cancelled');assert.equal(JSON.stringify(created.value),original);
});
test('state, authorization, schedule and cancellation policy are explicit',()=>{
 const created=bookingWorkflow.run(loaded);assert(created.ok);
 assert.deepEqual(bookingWorkflow.run({...loaded,current:created.value}),{ok:false,error:'AlreadyExists'});
 assert.deepEqual(bookingWorkflow.run({...loaded,input:changeInput()}),{ok:false,error:'Missing'});
 assert.deepEqual(bookingWorkflow.run({...loaded,current:created.value,input:cancelInput(),actor:actor('bob')}),{ok:false,error:'Forbidden'});
 assert.deepEqual(bookingWorkflow.run({...loaded,input:{...input,startsAt:now}}),{ok:false,error:'InvalidSchedule'});
 assert.deepEqual(bookingWorkflow.run({...loaded,current:created.value,input:cancelInput(),policy:{cancellationHours:73}}),{ok:false,error:'TooLate'});
 const cancelled=bookingWorkflow.run({...loaded,current:created.value,input:cancelInput()});assert(cancelled.ok);
 assert.deepEqual(bookingWorkflow.run({...loaded,current:cancelled.value,input:changeInput()}),{ok:false,error:'AlreadyCancelled'});
});
test('unknown input is parsed, stable IDs are not silently renamed, spoofed actor is removed',()=>{
 for(const raw of [null,{}, {...input,id:''},{...input,id:' one'},{...input,expectedVersion:'0'},{...input,operation:'delete'},{...input,startsAt:Infinity}])assert.equal(parseCommand(raw).ok,false);
 for(const raw of ['',42,' alice'])assert.equal(parseActor(raw).ok,false);
 const r=parseCommand({...input,actor:'mallory'});assert(r.ok);assert(!('actor'in r.value));
});
