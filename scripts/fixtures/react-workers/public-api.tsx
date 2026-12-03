import { createContext, useContext, useEffect } from 'react';
import { createServerRoot, defineServerOperation } from 'koyuki/react-server';
import { workflow, ok, err, type Result } from 'koyuki/core';
import { process, observeOperation, type ExecutionEvent } from 'koyuki';

const Actor = createContext<string | null>(null);
type Counters = { saves: number; events: string[] };
const positive = workflow('positive', (value: number): Result<number, 'Invalid'> => value > 0 ? ok(value) : err('Invalid'));
function run(value: number, actor: string, counters: Counters) {
  return process<number>().through(positive).effect('save', async amount => {
    // A request-owned timer makes overlapping HTTP invocations observable.
    await new Promise<void>(resolve => setTimeout(resolve, 10));
    counters.saves++;
    return ok({ actor, value: amount });
  }).runDetailed(value, {
    input: value => typeof value === 'number' ? value : null,
    result: result => result.ok ? 'ok' : 'error',
  });
}
export const operation = defineServerOperation<number, ReturnType<typeof run>>('workers.probe.v1');
function Service({ counters }: { counters: Counters }) {
  const actor = useContext(Actor);
  if (!actor) throw Error('Missing Actor Provider');
  useEffect(() => {
    counters.events.push('setup:' + actor);
    return () => { counters.events.push('cleanup:' + actor); };
  }, [actor, counters]);
  return <operation.Component onExecute={value => run(value, actor, counters)} />;
}
export async function probe(actor: string, input = 2) {
  const root = createServerRoot(), counters: Counters = { saves: 0, events: [] };
  try {
    await root.renderAsync(<Actor.Provider value={actor}><Service counters={counters} /></Actor.Provider>);
    const metadata: ExecutionEvent[] = [];
    const traced = observeOperation(operation, process<number>().through(positive));
    const unsubscribe = traced.subscribe(event => { metadata.push(event); });
    const traceResult = await traced.run(input, { executionId: 'worker-trace-' + actor });
    unsubscribe();
    if (!traceResult.ok || traceResult.value !== input || !metadata.some(event => event.step === 'positive' && event.kind === 'completed')) throw Error('Worker execution observation failed');
    if (metadata.some(event => !Number.isFinite(event.at))) throw Error('Worker monotonic timestamps missing');
    const accepted = await root.execute(operation, input);
    const rejected = await root.execute(operation, -1);
    return { accepted, rejected, counters };
  } finally { await root.unmountAsync(); }
}
