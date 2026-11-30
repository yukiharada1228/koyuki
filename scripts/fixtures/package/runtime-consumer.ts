
import * as api from 'koyuki';
import { ok, err, workflow, process, bindMutation, defineAction, collectEach, withReplay, type Result } from 'koyuki';
import { createElement } from 'react';
const flow = workflow('positive', (n: number): Result<number, 'Invalid'> => n > 0 ? ok(n) : err('Invalid')).then('double', n => ok(n * 2));
let writes = 0;
const mutation = bindMutation({ workflow: flow, operation: 'save', save: async (n: number) => { writes++; return ok(n); } });
const action = defineAction({ loadName: 'load', load: async (n: number) => ok(n), mutation });
const failed = await action.run(-1);
if (failed.ok || writes !== 0) throw Error('Failure did not stop save');
const report = await action.runDetailed(2);
if (!report.result.ok || report.result.value !== 4 || Number(writes) !== 1 || report.trace.length !== 4) throw Error('Action contract failed');
const command = process<number>().effect('save', async n => ok({ kind: 'committed' as const, value: n }));
const replay = withReplay(command, { lookup: () => ok({kind:'found' as const,value:7}), resolveAfter: () => false });
const cached = await replay.run(1);
if (!cached.ok || cached.value.kind !== 'replayed' || cached.value.value !== 7) throw Error('Replay failed');
const validation = collectEach((n: number) => n > 0 ? ok(n) : err('Invalid' as const))([1,-1]);
if (validation.ok) throw Error('Validation failed');
let identityIO=0;
const identityLoad=async(n:number)=>{identityIO++;return ok(n);};
const identitySave=async(n:number)=>{identityIO++;return ok(n);};
const identityRule=(n:number)=>ok(n+1);
for(const id of ['',' padded','same.v1']){
 let refused=false;
 try{api.business({name:'ids',operation:()=>id,load:identityLoad,save:identitySave,operations:{first:[identityRule],second:[identityRule]}});}
 catch(error){if(!(error instanceof TypeError)||!/OperationId/.test(error.message))throw error;refused=true;}
 if(!refused||identityIO!==0)throw Error('Invalid identity was accepted or started business IO');
}
const identityBusiness=api.business({name:'ids',load:identityLoad,save:identitySave,operations:{first:[identityRule]}});
const identityResult:Result<number,never>=await identityBusiness.first(1);
if(!identityResult.ok||identityResult.value!==2||Number(identityIO)!==2)throw Error('Valid identity lost execution types');
const reactServer = await import('koyuki/react-server');
let invalidRootCalls=0;
for(const name of ['', ' ', ' increment', 'increment ']){
 let declarationRefused=false;try{reactServer.defineServerOperation<number,number>(name);}catch(error){if(!(error instanceof TypeError))throw error;declarationRefused=true;}
 if(!declarationRefused)throw Error('Invalid React operation name accepted');
 const invalidRoot=reactServer.createServerRoot({onError:()=>{}});
 let registrationRefused=false;
 try{await invalidRoot.renderAsync(createElement(reactServer.ServerOperation,{name,onExecute:()=>++invalidRootCalls}));}
 catch(error){if(!(error instanceof TypeError))throw error;registrationRefused=true;}
 finally{await invalidRoot.unmountAsync();}
 if(!registrationRefused||invalidRootCalls!==0)throw Error('Invalid React registration started business execution');
}
const operation = reactServer.defineServerOperation<number, number>('increment');
const app = reactServer.createServerRoot();
await app.renderAsync(createElement(operation.Component, {onExecute: n => n + 1}));
if (await app.execute(operation, 1) !== 2) throw Error('Root export failed');
await app.unmountAsync();
if (false) {
 // @ts-expect-error the React host adapter is not a public package entry
 await import('koyuki/react-host');
 // @ts-expect-error operations retain their input type
 await app.execute(operation, 'wrong');
 // @ts-expect-error mutation rendering has been removed
 bindMutation({workflow:flow,operation:'save',save:async (n:number)=>ok(n),render:()=>null});
}
for (const name of ['h','ht','createContext','useContext','useResources','defineResource','defineOperation','Operation','Guard','On','Query','defineView','createApplication','createApplicationTemplate','defineApplication','defineProgram','replayOperation','replayOperations','describeView']) if (name in api) throw Error('Removed API exported: '+name);
for (const path of ['koyuki/jsx-runtime','koyuki/jsx-dev-runtime','koyuki/experimental','koyuki/react-host']) {
 let refused=false;try { await import(path); } catch(error) { if ((error as {code?:string}).code !== 'ERR_PACKAGE_PATH_NOT_EXPORTED') throw error; refused=true; }
 if (!refused) throw Error('Removed subpath resolved: '+path);
}
console.log('Current public types, business runtime, React root and removed-API refusals passed');
