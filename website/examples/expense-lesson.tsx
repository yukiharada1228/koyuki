/** @jsx h */
import { h, Fragment, workflow, ok, err, createContext, useContext, defineOperation, Operation, createApplication, type Result, type OperationIdentity } from 'koyuki';
// region:domain
export type Expense = { readonly id: string; readonly owner: string; readonly version: number } & (
  | { readonly kind: 'draft' }
  | { readonly kind: 'submitted' }
  | { readonly kind: 'approved'; readonly approvedBy: string }
  | { readonly kind: 'withdrawn'; readonly withdrawnBy: string; readonly previous: { readonly id: string; readonly owner: string; readonly version: number; readonly kind: 'submitted' } }
);
export interface Input { readonly id: string; readonly expectedVersion: number; readonly requestId: string }
export interface Loaded { readonly expense: Expense; readonly actor: string; readonly input: Input }
export const submitExpense = workflow('owner', (loaded: Loaded) => loaded.actor === loaded.expense.owner ? ok(loaded) : err('Forbidden' as const))
  .then('submit', ({expense, input}): Result<Expense, 'InvalidState'> => expense.kind === 'draft'
    ? ok({...expense, kind:'submitted', version:input.expectedVersion + 1}) : err('InvalidState'));
// endregion:domain
// region:workflow
export const approveExpense = workflow('manager', (loaded: Loaded) => loaded.actor === 'manager' && loaded.actor !== loaded.expense.owner ? ok(loaded) : err('Forbidden' as const))
  .then('approve', ({expense, actor, input}): Result<Expense, 'InvalidState'> => expense.kind === 'submitted'
    ? ok({...expense, kind:'approved', approvedBy:actor, version:input.expectedVersion + 1}) : err('InvalidState'));
// endregion:workflow
// region:hooks
export interface Repository {
  load(input: Input): Promise<Result<Expense,'Missing'>>;
  save(name: string, input: Input, actor: string, next: Expense): Promise<Result<Expense,'Conflict'>>;
}
const Expenses = createContext<Repository>();
const Actors = createContext<string>();
function useExpenseChange({name}: OperationIdentity) {
  const repository = useContext(Expenses), actor = useContext(Actors);
  return {
    load: async (input: Input) => {
      const result = await repository.load(input);
      return result.ok ? ok({expense:result.value, actor, input}) : result;
    },
    save: (next: Expense, input: Input) => repository.save(name,input,actor,next),
  };
}
// endregion:hooks
// region:operations
export const submission = defineOperation('lesson.submit.v1', identity => ({...useExpenseChange(identity), execute:submitExpense}));
export const approval = defineOperation('lesson.approve.v1', identity => ({...useExpenseChange(identity), execute:approveExpense}));
// endregion:operations
// region:withdrawal
export const withdrawExpense = workflow('withdraw-owner', (loaded: Loaded) => loaded.actor === loaded.expense.owner ? ok(loaded) : err('Forbidden' as const))
  .then('withdraw', ({expense,actor,input}): Result<Expense,'InvalidState'> => expense.kind === 'submitted'
    ? ok({id:expense.id,owner:expense.owner,kind:'withdrawn',withdrawnBy:actor,previous:structuredClone(expense),version:input.expectedVersion + 1}) : err('InvalidState'));
export const withdrawal = defineOperation('lesson.withdraw.v1', identity => ({...useExpenseChange(identity),execute:withdrawExpense}));
// endregion:withdrawal
// region:components
// All entries have the same request shape; this adapter also supports alpha.8 JSX.
function entry(operation: typeof submission) { return {operation,node:<Operation operation={operation}/>}; }
export const expenseOperations = {submit:entry(submission),approve:entry(approval),withdraw:entry(withdrawal)};
export function ExpenseBusiness() { return <Fragment>{Object.values(expenseOperations).map(value=>value.node)}</Fragment>; }
export function createExpenseApp(repository:Repository, actor:string) {
  return createApplication(<Expenses.Provider value={repository}><Actors.Provider value={actor}><ExpenseBusiness/></Actors.Provider></Expenses.Provider>);
}
// The HTTP host authenticates actor and validates Input before selecting this table.
export function selectOperation(action:string) { return Object.entries(expenseOperations).find(([key])=>key===action)?.[1].operation; }
// endregion:components
// region:cas
// Teaching adapter: atomic only within one JS isolate; not durable, no receipt/outbox.
export function memory(initial:Expense):Repository {
  let state=structuredClone(initial);
  return {
    load:async input=>input.id===state.id?ok(structuredClone(state)):err('Missing'),
    save:async (_name,input,_actor,next)=> {
      if(input.id!==state.id||input.expectedVersion!==state.version)return err('Conflict');
      state=structuredClone(next);return ok(structuredClone(state));
    },
  };
}
// endregion:cas
export async function verifyLesson() {
  function check(value:unknown,message:string):asserts value {if(!value)throw Error(message);}
  const draft:Expense={id:'one',owner:'employee',kind:'draft',version:1};
  const input:Input={id:'one',expectedVersion:1,requestId:'submit'};
  const pure=submitExpense.run({expense:draft,actor:'employee',input});
  check(pure.ok&&pure.value.kind==='submitted','PureSubmission');check(draft.kind==='draft','InputMutated');
  console.log('stage 1: independent domain passed');
  check(!approveExpense.run({expense:draft,actor:'employee',input}).ok,'SelfApproval');
  console.log('stage 2: workflow authorization passed');
  const repo=memory(draft),employee=createExpenseApp(repo,'employee'),manager=createExpenseApp(repo,'manager');
  const submitted=await employee.execute(submission,input);check(submitted.ok&&submitted.value.version===2,'Submission');
  console.log('stage 3: JSX / props / Hooks / Operation passed');
  const forbidden=await employee.execute(approval,{...input,expectedVersion:2,requestId:'forbidden'});check(!forbidden.ok&&forbidden.error==='Forbidden','ProviderIsolation');
  const approved=await manager.execute(approval,{...input,expectedVersion:2,requestId:'approve'});check(approved.ok&&approved.value.kind==='approved','ManagerApproval');
  console.log('stage 4: actor scope passed');
  const conflict=await repo.save('test',input,'employee',draft);check(!conflict.ok&&conflict.error==='Conflict','CAS');
  console.log('stage 5: stale save rejected');
  const other=memory(draft),app=createExpenseApp(other,'employee');
  await app.execute(submission,input);const chosen=selectOperation('withdraw');check(chosen===withdrawal,'OperationTable');
  const report=await app.executeDetailed(chosen,{...input,expectedVersion:2,requestId:'withdraw'});
  check(report.result.ok&&report.result.value.kind==='withdrawn','Withdrawal');
  check(report.trace.some(row=>row.step==='withdraw'),'InternalTrace');
  console.log('stage 7: withdrawal / shared table / trace passed');
  if(false){
    // @ts-expect-error Operation input remains typed.
    void app.execute(withdrawal,{...input,expectedVersion:'2'});
    // @ts-expect-error Adjacent workflow types must agree.
    submitExpense.then('wrong',(value:number)=>ok(value));
  }
  return report.result;
}
