export { exploreModel } from 'koyuki/testing';
import { workflow, ok, err, bindMutation, defineAction, type Result, type Workflow } from 'koyuki';
import { h, Operation, createApplication, createContext, useContext, defineResource, defineOperation, type BusinessContext } from 'koyuki/experimental';
export interface Actor { readonly id: string }
export const Actors = createContext<Actor>();
export const approved = workflow('validate', (input: { amount: number; actor: Actor }): Result<number, 'Negative'> => input.amount < 0 ? err('Negative') : ok(input.amount))
  .then('approve', amount => ok({ amount }));
const facts = defineResource('worker.facts', () => {
  const actor = useContext(Actors);
  return (input: { amount: number }) => ok({ ...input, actor });
});
export const approval = defineOperation('worker.approve.v1', {
  needs: facts, execute: approved, useSave: () => async (value: { amount: number }) => ok(value),
});
export const makeApp = (actor: Actor) => createApplication(<Actors.Provider value={actor}><Operation operation={approval} /></Actors.Provider>);
const inferredApproval = () => makeApp({ id: 'actor' }).execute(approval, { amount: 1 });
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
const exactOutcome: Equal<Awaited<ReturnType<typeof inferredApproval>>, Result<{ amount: number }, 'Negative'>> = true;
void exactOutcome;
const mutation = bindMutation({ operation: 'worker.save', workflow: workflow('worker.rule', (n: number) => ok(n + 1)), save: async (n: number) => ok(n) });
export const action = defineAction({ loadName: 'worker.load', load: async (n: number) => ok(n), mutation });
function refusalChecks(context: BusinessContext<{ id: string; role: string }>, flow: Workflow<number, number, never>) {
  // @ts-expect-error A Provider accepting a narrower Actor must not be widened.
  const widened: BusinessContext<Actor> = context;
  // @ts-expect-error Runtime services are not part of the public authoring API.
  Actors.service;
  // @ts-expect-error The compiled graph is internal.
  approved.toEffect;
  // @ts-expect-error Action is an authoring contract, not an Effect interpreter API.
  action.toEffect;
  // @ts-expect-error The public operation retains exact request input types.
  makeApp({ id: 'actor' }).execute(approval, { amount: 'wrong' });
  void widened;
}
void refusalChecks;
