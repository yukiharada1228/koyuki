import { RunnableLambda, RunnableSequence } from '@langchain/core/runnables';
import { workflow, ok, err, type Result } from 'koyuki';
import * as EResult from 'effect/Result';
import * as Effect from 'effect/Effect';
const first=RunnableLambda.from((n:number)=>n+1);
const second=RunnableLambda.from((text:string)=>text.toUpperCase());
// This compiles in the inspected version: intermediate connectivity is erased by from().
export const uncheckedIntermediate=RunnableSequence.from([first,second]);
if(false){
 // @ts-expect-error Typed pipe rejects an incompatible ordinary callback.
 first.pipe((text:string)=>text.toUpperCase());
 // @ts-expect-error Koyuki checks each declared step, not just sequence endpoints.
 workflow('number',(n:number)=>ok(n+1)).then('text',(text:string)=>ok(text.toUpperCase()));
}
interface Draft { readonly kind:'draft';readonly amount:number }
interface Approved { readonly kind:'approved';readonly amount:number;readonly approvedBy:string }
interface Actor { readonly id:string;readonly role:'manager'|'employee' }
interface Authorized { readonly expense:Draft;readonly actor:Actor;readonly authorized:true }
export const authorize=(input:{expense:Draft;actor:Actor}):EResult.Result<Authorized,'Forbidden'>=>input.actor.role==='manager'?EResult.succeed({...input,authorized:true}):EResult.fail('Forbidden');
export const approve=(input:Authorized):EResult.Result<Approved,never>=>EResult.succeed({kind:'approved',amount:input.expense.amount,approvedBy:input.actor.id});
export const pureApproval=(input:{expense:Draft;actor:Actor})=>EResult.gen(function*(){const permitted=yield* authorize(input);return yield* approve(permitted);});
const expected:(input:{expense:Draft;actor:Actor})=>EResult.Result<Approved,'Forbidden'>=pureApproval;
void expected;
if(false){
 // @ts-expect-error Approval still requires proof of authorization.
 approve({expense:{kind:'draft',amount:1},actor:{id:'a',role:'employee'}});
}
export const pureEffectBridge=(input:{expense:Draft;actor:Actor})=>Effect.gen(function*(){return yield* Effect.fromResult(pureApproval(input));});
const expectedEffect:(input:{expense:Draft;actor:Actor})=>Effect.Effect<Approved,'Forbidden'>=pureEffectBridge;
void expectedEffect;
export const oldValidation=(n:number):Result<number,'Negative'>=>n<0?err('Negative'):ok(n);

export type ExpectedApproval=(input:{expense:Draft;actor:Actor})=>EResult.Result<Approved,'Forbidden'>;

if(false){
 // @ts-expect-error Result is not itself an Effect; bridge explicitly.
 Effect.gen(function*(){return yield* EResult.succeed(1);});
}
