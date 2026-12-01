import assert from 'node:assert/strict';
import {parseActor,parseCommand} from './model.js';
export const now=1000000;
export function actor(value='alice'){const r=parseActor(value);assert(r.ok);return r.value;}
export function createInput(id='one',requestId='create-'+id){const r=parseCommand({operation:'create',id,requestId,expectedVersion:0,title:'Planning',room:'A',startsAt:now+72*3600000});assert(r.ok&&r.value.operation==='create');return r.value;}
export function changeInput(id='one',requestId='change-'+id,expectedVersion=1){const r=parseCommand({...createInput(id),operation:'change',expectedVersion,requestId,title:'Revised'});assert(r.ok&&r.value.operation==='change');return r.value;}
export function cancelInput(id='one',requestId='cancel-'+id,expectedVersion=1){const r=parseCommand({operation:'cancel',id,requestId,expectedVersion});assert(r.ok&&r.value.operation==='cancel');return r.value;}
