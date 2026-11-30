import {useMemo} from 'react';
import {defineUseCase,defineUseCaseGroup,business,defineTransition,ok,err,
 type Result,type RequestExecution,type GroupExecution,type Execution,type ReplayBoundary} from 'koyuki';
const transition=defineTransition({
 validate:(value:number):Result<number,'Invalid'>=>value>0?ok(value):err('Invalid'),
 evolve:(value:number)=>ok(value*2),
});
export interface Ports<I extends object,LE,SE>{
 load(input:I):Promise<Result<number,LE>>;
 save(value:number,execution:RequestExecution<I>):Promise<Result<number,SE>>;
}
export function genericUseCase<I extends object,LE,SE>(ports:Ports<I,LE,SE>){
 const adapter={operation:'number.double.v1',load:ports.load.bind(ports),save:ports.save.bind(ports)};
 return defineUseCase({...adapter,transition});
}
export function useGenericUseCase<I extends object,LE,SE>(ports:Ports<I,LE,SE>){
 return useMemo(()=>genericUseCase(ports),[ports]);
}
export function genericGroup<I extends object,LE,SE>(ports:Ports<I,LE,SE>){
 return defineUseCaseGroup({operation:(_name:'double')=>'number.double.v1',
 save:(value:number,execution:GroupExecution<'double',I>)=>ports.save(value,execution),
 }).on('double',{load:(input:I)=>ports.load(input),transition});
}
export function genericBusiness<I extends object,LE,SE>(ports:Ports<I,LE,SE>){
 return business({name:'numbers',load:(input:I)=>ports.load(input),
 save:(value:number,execution:GroupExecution<'double',I>)=>ports.save(value,execution),
 operations:{double:[(value:number)=>value>0?ok(value*2):err('Invalid')]}});
}
export interface ReplayPorts<I extends object,LE,SE>{
 load(input:I):Promise<Result<number,LE>>;
 save(value:number,execution:RequestExecution<I>):Promise<Result<Execution<number>,SE>>;
}
export function optionalReplay<I extends object,LE,SE,RE>(ports:ReplayPorts<I,LE,SE>,replay:ReplayBoundary<I,number,LE|SE|'Invalid',RE>|undefined){
 const adapter={operation:'number.double.v1',load:ports.load.bind(ports),save:ports.save.bind(ports)};
 return defineUseCase({...adapter,transition,replay});
}
export function genericReplay<R extends ReplayBoundary<{id:string},number,'Missing'|'SaveFailed'|'Invalid','Unavailable'>|undefined>(ports:ReplayPorts<{id:string},'Missing','SaveFailed'>,replay:R){
 const adapter={operation:'number.double.v1',load:ports.load.bind(ports),save:ports.save.bind(ports)};
 return defineUseCase({...adapter,transition,replay});
}

export async function verifyGenericDeclarations() {
 const input = { id: 'number-1', actor: 'manager-1' };
 for (const factory of [genericUseCase, genericGroup, genericBusiness]) {
  for (const scenario of ['success', 'invalid', 'missing', 'save-failed'] as const) {
   let saves = 0;
   const ports: Ports<typeof input, 'Missing', 'SaveFailed'> = {
    async load(request) {
     if (request !== input) throw Error('Request identity changed');
     return scenario === 'missing' ? err('Missing') : ok(scenario === 'invalid' ? -1 : 3);
    },
    async save(value, execution) {
     saves++;
     if (value !== 6 || execution.request !== input) throw Error('Save context changed');
     return scenario === 'save-failed' ? err('SaveFailed') : ok(value);
    },
   };
   const operation = factory(ports);
   if (saves !== 0) throw Error('Construction performed I/O');
   const result = 'double' in operation ? await operation.double(input) : await operation.run(input);
   if (scenario === 'success' ? !result.ok || result.value !== 6 : result.ok || result.error !== ({ invalid: 'Invalid', missing: 'Missing', 'save-failed': 'SaveFailed' }[scenario])) throw Error('Generic declaration result changed');
   if (saves !== (scenario === 'success' || scenario === 'save-failed' ? 1 : 0)) throw Error('Generic declaration save boundary changed');
  }
 }
}
