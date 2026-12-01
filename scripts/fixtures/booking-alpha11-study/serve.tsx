import {SqliteBookings} from './repository.js';
import {createBookingServer} from './http.js';
import {mkdirSync} from 'node:fs';
// Loopback demonstration only. Production supplies verified sessions, not these fixed tokens.
mkdirSync('evidence',{recursive:true});const repository=new SqliteBookings('evidence/demo.sqlite');
const delivered=new Set<string>();
const api=createBookingServer({repository,clock:Date.now,cancellationHours:24,notify:async event=>{if(!delivered.has(event.id)){console.log('notification',event);delivered.add(event.id);}}},async request=>request.headers.authorization==='Bearer demo-alice'?{id:'alice',role:'member'}:request.headers.authorization==='Bearer demo-bob'?{id:'bob',role:'member'}:request.headers.authorization==='Bearer demo-alice-admin'?{id:'alice',role:'admin'}:null);
api.server.listen(4180,'127.0.0.1',()=>console.log('POST http://127.0.0.1:4180/bookings; local demo bearer token: demo-alice'));
process.once('SIGINT',()=>{void api.close().then(()=>repository.close());});
