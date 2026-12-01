import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {parseActor,parseCommand} from './model.js';
import {SqliteBookings} from './repository.js';
import {startService} from './app.js';
import type {Notification} from './ports.js';
import {actor,now} from './fixtures.js';
export * from './fixtures.js';
export async function setup(options:{filename?:string;name?:string;notify?:(event:Notification)=>Promise<void>;hours?:number}={}){
 mkdirSync('evidence',{recursive:true});const filename=options.filename??join(mkdtempSync('evidence/database-'),'bookings.sqlite');
 const repository=new SqliteBookings(filename),delivered:Notification[]=[];
 const notify=options.notify??(async(event:Notification)=>{delivered.push(event);});
 const props={repository,actor:actor(options.name),notify,clock:()=>now,cancellationHours:options.hours??24};
 const root=await startService(props);
 return {repository,root,filename,delivered,props,async close(){await root.unmountAsync();repository.close();}};
}
