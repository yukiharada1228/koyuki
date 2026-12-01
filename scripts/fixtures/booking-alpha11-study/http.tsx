import {createServer,type IncomingMessage} from 'node:http';
import {parseCommand,parsePrincipal,type Command} from './model.js';
import {startService,creation,change,cancellation,type ServiceProps} from './app.js';
import type {BookingReport} from './use-case.js';
import type {createServerRoot} from 'koyuki/react-server';
// This switch narrows a business command union; it never repeats a registration name.
export function dispatch(root:ReturnType<typeof createServerRoot>,input:Command):Promise<BookingReport>{
 switch(input.operation){case 'create':return root.execute(creation,input);case 'change':return root.execute(change,input);case 'cancel':return root.execute(cancellation,input);}
}
export function createBookingServer(props:Omit<ServiceProps,'actor'|'actorRole'>,authenticate:(request:IncomingMessage)=>Promise<unknown>){
 const pending=new Set<Promise<void>>();
 const server=createServer((request,response)=>{
  const json=(status:number,value:unknown)=>{response.writeHead(status,{'content-type':'application/json'});response.end(JSON.stringify(value));};
  const work=(async()=>{
   if(request.method!=='POST'||request.url!=='/bookings'){json(404,{error:'NotFound'});return;}
   const actor=parsePrincipal(await authenticate(request));if(!actor.ok){json(401,{error:'Unauthenticated'});return;}
   let raw:unknown;
   try{let body='';request.setEncoding('utf8');for await(const chunk of request){body+=String(chunk);if(Buffer.byteLength(body)>16384){json(413,{error:'InputTooLarge'});return;}}raw=JSON.parse(body);}catch{json(400,{error:'InvalidJson'});return;}
   const parsed=parseCommand(raw);if(!parsed.ok){json(400,parsed);return;}
   const root=await startService({...props,actor:actor.value.id,actorRole:actor.value.role});
   try{const report=await dispatch(root,parsed.value);json(report.result.ok?200:report.result.error==='Forbidden'?403:409,report);}finally{await root.unmountAsync();}
  })().catch(()=>{if(!response.headersSent)response.writeHead(500,{'content-type':'application/json'});response.end(JSON.stringify({error:'InternalError'}));});
  pending.add(work);void work.finally(()=>pending.delete(work));
 });
 return {server,async close(){await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));await Promise.all([...pending]);}};
}
