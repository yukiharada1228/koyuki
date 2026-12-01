import assert from 'node:assert/strict';
import {setup,createInput,changeInput,cancelInput} from './test-support.js';
import {creation,change,cancellation} from './app.js';
const h=await setup();try{
 for(const report of [await h.root.execute(creation,createInput()),await h.root.execute(change,changeInput()),await h.root.execute(cancellation,cancelInput('one','cancel',2))]){assert(report.result.ok);console.log(JSON.stringify(report.result));}
 console.log(JSON.stringify({database:h.filename,...h.repository.counts()}));
}finally{await h.close();}
