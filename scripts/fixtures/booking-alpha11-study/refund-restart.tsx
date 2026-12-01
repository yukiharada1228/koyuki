import {writeFileSync} from 'node:fs';import {join} from 'node:path';import assert from 'node:assert/strict';
import {SqliteBookings} from './repository.js';import {MockPayments} from './mock-payments.js';
import {startRefundService} from './refund.js';import {creation,cancellation} from './app.js';
import {actor,now,createInput,cancelInput} from './fixtures.js';
const phase=process.argv[2],directory=process.argv[3];if(!directory||(phase!=='crash'&&phase!=='recover'))throw Error('Expected crash|recover and a test directory');
const repository=new SqliteBookings(join(directory,'bookings.sqlite')),payments=new MockPayments(join(directory,'payments.sqlite'));
const root=await startRefundService({repository,actor:actor(),clock:()=>now,cancellationHours:24,notify:async()=>{}},payments);
try{
 if(phase==='crash'){
  payments.charge(createInput().id,actor(),1200);await root.execute(creation,createInput());payments.faults.afterRefund=true;
  const report=await root.execute(cancellation,cancelInput());assert(report.result.ok&&report.result.value.kind==='committed');assert.equal(report.deliveryFailures.length,1);assert.equal(payments.count(),1);assert.equal(repository.counts().pending,1);
  writeFileSync(join(directory,'before-crash.json'),JSON.stringify({result:report.result,refunds:payments.count(),pending:repository.counts().pending}));
  // Deliberately bypass finally/close: recovery must not depend on in-memory cleanup.
  process.kill(process.pid,'SIGKILL');throw Error('SIGKILL did not terminate process');
 }
 const report=await root.execute(cancellation,cancelInput());assert(report.result.ok&&report.result.value.kind==='replayed');assert.equal(report.attempt,null);assert.equal(repository.metrics.saveAttempts,0);assert.equal(payments.metrics.effects,0);assert.equal(payments.count(),1);assert.equal(repository.counts().pending,0);
 writeFileSync(join(directory,'after-restart.json'),JSON.stringify({result:report.result,refunds:payments.count(),newRefunds:payments.metrics.effects,newSaves:repository.metrics.saveAttempts,pending:repository.counts().pending}));
}finally{await root.unmountAsync();repository.close();payments.close();}
