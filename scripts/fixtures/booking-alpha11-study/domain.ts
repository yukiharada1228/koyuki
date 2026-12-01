import {ok,err,workflow,type Result} from 'koyuki/core';
import type {Booking,ActorId,Command,Policy,ActorRole} from './model.js';
export type RuleError='Forbidden'|'Missing'|'AlreadyExists'|'AlreadyCancelled'|'TooLate'|'InvalidSchedule'|'VersionExhausted'|'Conflict';
export type Loaded=Readonly<{current:Booking|null;input:Command;actor:ActorId;actorRole:ActorRole;policy:Policy;now:number}>;
export function authorize(context:Loaded):Result<Loaded,RuleError> {
 const {current,input,actor}=context;
 if(input.operation==='create')return current?err('AlreadyExists'):ok(context);
 if(!current)return err('Missing');
 if(current.owner!==actor)return err('Forbidden');
 if(current.kind==='cancelled')return err('AlreadyCancelled');
 if(current.version!==input.expectedVersion)return err('Conflict');
 return ok(context);
}
export function validate(context:Loaded):Result<Loaded,RuleError> {
 const {current,input,policy,now,actorRole}=context;
 if(input.operation==='cancel'){
  if(!current)return err('Missing');
  if(actorRole!=='admin'&&current.startsAt-now<policy.cancellationHours*3600000)return err('TooLate');
 }else if(input.startsAt<=now||!input.title.trim()||!input.room.trim())return err('InvalidSchedule');
 if(current&&current.version>=Number.MAX_SAFE_INTEGER)return err('VersionExhausted');
 return ok(context);
}
export function evolve({current,input,actor}:Loaded):Result<Booking,RuleError> {
 if(input.operation==='create')return ok({id:input.id,owner:actor,title:input.title,room:input.room,startsAt:input.startsAt,kind:'booked',version:1});
 if(!current)return err('Missing');
 return input.operation==='cancel'?ok({...current,kind:'cancelled',version:current.version+1}):ok({...current,title:input.title,room:input.room,startsAt:input.startsAt,version:current.version+1});
}
export const bookingWorkflow=workflow('authorize-booking',authorize).then('validate-booking',validate).then('evolve-booking',evolve);
