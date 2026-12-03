import test from 'node:test';
import assert from 'node:assert/strict';
import { createContext, createElement, useContext, useLayoutEffect, useMemo } from 'react';
import { createServerRoot, defineServerOperation } from 'koyuki/react-server';
import { observeOperation, process, workflow, ok, err, type Result, type ExecutionEvent } from 'koyuki';

test('React Context and Hook compose observed operations without render IO; unmount unsubscribes while the business attempt completes', { timeout: 10000 }, async t => {
  const Actor = createContext<string | null>(null), events: ExecutionEvent[] = [];
  let saves = 0, release!: () => void, enter!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { enter = resolve; });
  const make = (actor: string) => process<number>()
    .through(workflow('validate', (n: number): Result<number, 'Invalid'> => n > 0 ? ok(n) : err('Invalid')))
    .effect('save', async n => { saves++; enter(); await gate; return ok({ actor, amount: n }); });
  type Response = ReturnType<ReturnType<typeof make>['runDetailed']>;
  const approval = defineServerOperation<number, Response>('react.observed.approve.v1');
  function Expenses() {
    const actor = useContext(Actor); if (!actor) throw Error('Actor required');
    const observed = useMemo(() => observeOperation(approval, make(actor)), [actor]);
    // Layout subscriptions are committed before renderAsync resolves. A passive
    // useEffect is not a prerequisite for execute and is deliberately not used.
    useLayoutEffect(() => observed.subscribe(event => events.push(event)), [observed]);
    return createElement(approval.Component, { onExecute: (input: number) => observed.runDetailed(input, { executionId: 'request-attempt-1' }) });
  }
  const root = createServerRoot();
  t.after(async () => { release(); await root.unmountAsync(); });
  await root.renderAsync(createElement(Actor.Provider, { value: 'private-actor' }, createElement(Expenses)));
  assert.equal(saves, 0); assert.equal(events.length, 0);
  const executing = root.execute(approval, 1200); await entered;
  assert.equal(saves, 1);
  assert(events.some(event => event.step === 'validate' && event.kind === 'completed'));
  assert(events.some(event => event.step === 'save' && event.kind === 'started'));
  assert(!JSON.stringify(events).includes('private-actor'));
  await root.unmountAsync();
  const count = events.length; release();
  const report = await executing;
  assert.deepEqual(report.result, ok({ actor: 'private-actor', amount: 1200 }));
  assert.equal(events.length, count); assert.equal(saves, 1);
});
