import {mkdirSync,mkdtempSync} from 'node:fs';import {join} from 'node:path';
import {SqliteBookings} from './repository.js';import {MockPayments} from './mock-payments.js';
import {startRefundService} from './refund.js';import {creation,cancellation} from './app.js';
import {actor,now,createInput,cancelInput} from './fixtures.js';
mkdirSync('evidence',{recursive:true});const directory=mkdtempSync('evidence/refund-demo-');
const repository=new SqliteBookings(join(directory,'bookings.sqlite')),payments=new MockPayments(join(directory,'payments.sqlite'));
const root=await startRefundService({repository,actor:actor(),clock:()=>now,cancellationHours:24,notify:async event=>{console.log('notification',event.type);}},payments);
try{
 // Seed an already-paid booking in the provider simulator. No actual payment occurs.
 payments.charge(createInput().id,actor(),1200);await root.execute(creation,createInput());
 payments.faults.unavailable=true;const cancelled=await root.execute(cancellation,cancelInput());
 console.log(JSON.stringify({phase:'payment-offline',result:cancelled.result,deliveryFailures:cancelled.deliveryFailures.length,pending:repository.counts().pending,refunds:payments.count()}));
 payments.faults.unavailable=false;const recovered=await root.execute(cancellation,cancelInput());
 console.log(JSON.stringify({phase:'recovered',result:recovered.result,pending:repository.counts().pending,refunds:payments.count(),database:directory}));
 if(!cancelled.result.ok||cancelled.deliveryFailures.length!==1||!recovered.result.ok||recovered.result.value.kind!=='replayed'||payments.count()!==1||repository.counts().pending!==0)throw Error('RefundDemoContractFailed');
}finally{await root.unmountAsync();repository.close();payments.close();}
