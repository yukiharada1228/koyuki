/** @jsx h */
import test from 'node:test';
import assert from 'node:assert/strict';
import { h, Fragment, createApplication, createContext, useContext, useResources, defineResource, defineOperation, defineEvent, emit, Operation, On, type OperationIdentity } from './framework/authoring.js';
import { ok, err, workflow, type Result } from './framework/index.js';
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
type Request = { readonly id: number };
type Saved = { readonly id: number; readonly by: string };
interface Repository {
  load(input: Request): Promise<Result<number, 'Missing'>>;
  save(name: string, value: Saved): Promise<Result<Saved, 'Conflict'>>;
}
const RepositoryContext = createContext<Repository>();
const Actor = createContext<string>();
const current = defineResource('hook.current', () => {
  const repository = useContext(RepositoryContext);
  return (input: Request) => repository.load(input);
});
const actor = defineResource('hook.actor', () => {
  const value = useContext(Actor); return () => ok(value);
});
const decide = workflow('positive', (input: { value: number; duplicate: number; actor: string }): Result<Saved, 'Denied'> =>
  input.value > 0 ? ok({ id: input.duplicate, by: input.actor }) : err('Denied'));
function usePersistence(identity: OperationIdentity) {
  const repository = useContext(RepositoryContext);
  assert(Object.isFrozen(identity));
  return {
    load: useResources({ value: current, duplicate: current, actor }),
    save: (value: Saved) => repository.save(identity.name, value),
  };
}
const approval = defineOperation('hook.approve.v1', identity => ({ ...usePersistence(identity), execute: decide }));
const cancellation = defineOperation('hook.cancel.v1', identity => ({ ...usePersistence(identity), execute: decide }));
function Business() { return <Fragment><Operation operation={approval} /><Operation operation={cancellation} /></Fragment>; }
function mount(repository: Repository, by: string) {
  return createApplication(<RepositoryContext.Provider value={repository}><Actor.Provider value={by}><Business /></Actor.Provider></RepositoryContext.Provider>);
}
test('custom resource/persistence Hook shares a graph, retains exact contracts and scopes concurrent applications', async () => {
  let loads = 0; const writes: { name: string; value: Saved }[] = [];
  const repository: Repository = {
    async load(input) { loads++; return ok(input.id); },
    async save(name, value) { writes.push({ name, value }); return ok(value); },
  };
  const first = mount(repository, 'alice'), second = mount(repository, 'bob');
  assert.equal(loads, 0); assert.equal(writes.length, 0);
  const [a, b] = await Promise.all([first.execute(approval, { id: 1 }), second.execute(cancellation, { id: 2 })]);
  const exact: Equal<typeof a, Result<Saved, 'Missing' | 'Denied' | 'Conflict'>> = true; void exact;
  assert.deepEqual(a, ok({ id: 1, by: 'alice' })); assert.deepEqual(b, ok({ id: 2, by: 'bob' }));
  assert.equal(loads, 2); // once per request, although current is needed twice
  assert.deepEqual(writes.map(row => row.name).sort(), ['hook.approve.v1', 'hook.cancel.v1']);
  const detail = await first.executeDetailed(approval, { id: 3 });
  assert(detail.trace.some(row => row.step === 'resource:hook.current'));
  assert(detail.trace.some(row => row.step === 'positive'));
  assert.equal(loads, 3); // not shared with a previous request
  if (false) {
    // @ts-expect-error Resource request type survives the custom Hook and spread.
    void first.execute(approval, { id: 'wrong' });
    // @ts-expect-error The saved business value cannot be silently widened to a number.
    const invalid: Result<number, unknown> = a; void invalid;
  }
});
test('custom Hook does not save a rejected rule and preserves a storage failure', async () => {
  let saves = 0;
  const app = mount({ async load(input) { return ok(input.id); }, async save() { saves++; return err('Conflict'); } }, 'alice');
  assert.deepEqual(await app.execute(approval, { id: -1 }), err('Denied')); assert.equal(saves, 0);
  assert.deepEqual(await app.execute(approval, { id: 1 }), err('Conflict')); assert.equal(saves, 1);
});
test('resource Hook requires a component scope and rejects duplicate graphs before IO', () => {
  assert.throws(() => useResources(current), /HooksRequireComponentEvaluation/);
  let reads = 0;
  const duplicate = defineResource('hook.current', () => async (_input: Request) => { reads++; return ok(2); });
  const operation = defineOperation('broken.v1', () => ({
    load: useResources({ value: current, duplicate, actor }), execute: decide, save: async (value: Saved) => ok(value),
  }));
  const repository: Repository = { async load() { reads++; return ok(1); }, async save(_name, value) { return ok(value); } };
  assert.throws(() => createApplication(<RepositoryContext.Provider value={repository}><Actor.Provider value="alice"><Operation operation={operation} /></Actor.Provider></RepositoryContext.Provider>), /DuplicateResource:hook.current/);
  assert.equal(reads, 0);
});
test('Hook-defined events retain save-before-delivery and saved results on notification failure', async () => {
  const order: string[] = []; let failSave = true;
  const event = defineEvent<Saved>('hook.saved.v1');
  const source = defineOperation('hook.source.v1', () => ({
    load: async (input: Saved) => ok(input), execute: (value: Saved) => ok(value), emits: [emit(event)],
    save: async (value: Saved): Promise<Result<Saved, 'Conflict'>> => { order.push('save'); return failSave ? err('Conflict') : ok(value); },
  }));
  const receiver = defineOperation('hook.notification.v1', () => ({
    load: async (input: Saved) => { order.push('notify'); return ok(input); }, execute: (value: Saved) => ok(value),
    save: async (_value: Saved) => err('Unavailable' as const),
  }));
  const app = createApplication(<Fragment><Operation operation={source} /><On event={event} operation={receiver} /></Fragment>);
  assert.deepEqual(await app.execute(source, { id: 1, by: 'a' }), err('Conflict'));
  assert.deepEqual(order, ['save']);
  failSave = false;
  const result = await app.executeDetailed(source, { id: 1, by: 'a' });
  assert.deepEqual(result.result, ok({ id: 1, by: 'a' })); assert.deepEqual(order, ['save', 'save', 'notify']);
  assert.equal(result.deliveries[0]?.status, 'error');
  if (false) {
    const wrong = defineEvent<number>('wrong.v1');
    // @ts-expect-error An event with a different payload cannot be emitted by this decision.
    defineOperation('bad-emission', () => ({ load: async (value: Saved) => ok(value), execute: (value: Saved) => ok(value), save: async (value: Saved) => ok(value), emits: [emit(wrong)] }));
  }
});
