/** @jsx h */
import test from 'node:test';
import assert from 'node:assert/strict';
import { h, Fragment, createApplicationTemplate, Operation } from './framework/authoring.js';
import { ok, err, type Result } from './framework/index.js';
import { ExpenseRepositoryContext, ActorContext, submission, approval, type ExpenseRepository } from './experiments/react-business/expense.js';
import type { ExpenseError } from './examples/expense.js';
import type { Actor, Input, Loaded, Change, ExpenseState, RuleError } from './expenses/domain.js';
const owner: Actor = { id: 'owner', role: 'employee', active: true };
const manager: Actor = { id: 'boss', role: 'manager', active: true };
const draft: ExpenseState = { id: 'one', owner: 'owner', kind: 'draft', amount: 10000, receipt: true, version: 1 };
class Repository implements ExpenseRepository {
  saves = 0;
  constructor(public current: ExpenseState, readonly fail = false) {}
  async load(input: Input, actor: Actor): Promise<Result<Loaded, 'LoadFailed'>> {
    return ok({ current: this.current, input, actor });
  }
  async save(change: Change): Promise<Result<Change, 'SaveFailed'>> {
    if (this.fail) return err('SaveFailed');
    this.saves++; this.current = change.next; return ok(change);
  }
}
function business(repository: Repository) {
  return createApplicationTemplate(<ExpenseRepositoryContext.Provider value={repository}>
    <Fragment><Operation operation={submission} /><Operation operation={approval} /></Fragment>
  </ExpenseRepositoryContext.Provider>);
}
test('two operations share a save Hook, retain method receiver and keep parallel Provider scopes isolated', async () => {
  const first = new Repository(draft), second = new Repository({ ...draft, id: 'two' });
  const a = business(first), b = business(second);
  const employee = (app: typeof a) => app.scope(children => <ActorContext.Provider value={owner}>{children}</ActorContext.Provider>);
  const boss = (app: typeof a) => app.scope(children => <ActorContext.Provider value={manager}>{children}</ActorContext.Provider>);
  assert.equal(first.saves + second.saves, 0);
  const results = await Promise.all([
    employee(a).execute(submission, { id: 'one', expectedVersion: 1 }),
    employee(b).execute(submission, { id: 'two', expectedVersion: 1 }),
  ]);
  assert(results.every(result => result.ok));
  const approved = await boss(a).executeDetailed(approval, { id: 'one', expectedVersion: 2 });
  assert(approved.result.ok);
  assert(approved.trace.some(row => row.step === 'authorize-approval'));
  assert.equal(first.current.kind, 'approved'); assert.equal(second.current.kind, 'manager');
  assert.equal(first.saves, 2); assert.equal(second.saves, 1);
  const exact: Result<Change, RuleError | ExpenseError | 'LoadFailed' | 'SaveFailed'> = results[0]!;
  assert(exact.ok);
  if (false) {
    // @ts-expect-error The shared save Hook must not widen operation input.
    void employee(a).execute(submission, { id: 'one' });
  }
});
test('shared save preserves storage failures and business rejection never saves', async () => {
  const repository = new Repository(draft, true), app = business(repository);
  const employee = app.scope(children => <ActorContext.Provider value={owner}>{children}</ActorContext.Provider>);
  assert.deepEqual(await employee.execute(submission, { id: 'one', expectedVersion: 1 }), err('SaveFailed'));
  assert.deepEqual(await employee.execute(approval, { id: 'one', expectedVersion: 1 }), err({ kind: 'InvalidState' }));
  assert.equal(repository.saves, 0); assert.equal(repository.current.kind, 'draft');
});
