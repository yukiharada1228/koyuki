
import { createElement, Fragment, useState, useEffect, createContext, useContext } from 'react';
import { createServerRoot, ServerOperation, defineServerOperation } from 'koyuki/react-server';
import { workflow, ok } from 'koyuki';
const Actor = createContext('anonymous');
const business = workflow('approve', (input: number) => ok(input + 1));
let effects = 0;
function Service() {
  const actor = useContext(Actor);
  const [count, setCount] = useState(0);
  useEffect(() => { effects++; return () => { effects--; }; }, []);
  return createElement(ServerOperation<number, unknown>, { name: 'approve', onExecute: (input: number) => {
    setCount(value => value + 1);
    return { actor, count, result: business.run(input) };
  } });
}
const root = createServerRoot({ onError(error) { throw error; } });
await new Promise<void>(resolve => root.render(createElement(Actor.Provider, {value:'manager'}, createElement(Service)), resolve));
const result = await root.executeByName('approve', 4);
if (JSON.stringify(result) !== JSON.stringify({actor:'manager',count:0,result:{ok:true,value:5}})) throw Error('Incorrect result');
await new Promise<void>(resolve => root.unmount(resolve));
// The unmount callback marks commit; passive cleanup can follow.
await new Promise(resolve => setTimeout(resolve, 20));
if (effects !== 0) throw Error('Effect leaked after unmount');
const first = defineServerOperation<void, number>('duplicate');
const second = defineServerOperation<void, number>('duplicate');
let calls = 0, rejected = false;
const duplicateRoot = createServerRoot();
try {
  if (false) {
    // @ts-expect-error the ordinary API does not accept external names
    duplicateRoot.execute('duplicate', undefined);
    // @ts-expect-error the explicit name boundary returns unknown
    const typed: number = await duplicateRoot.executeByName('duplicate', undefined);
    void typed;
  }
  const valid = createElement(first.Component, {onExecute: () => ++calls});
  try { await duplicateRoot.renderAsync(createElement(Fragment, null, valid,
    createElement(second.Component, {onExecute: () => ++calls}))); }
  catch (error) { if (!(error instanceof Error) || !error.message.includes('Duplicate operation')) throw error; rejected = true; }
  if (!rejected || calls !== 0) throw Error('Duplicate registration was accepted or executed business code');
  await duplicateRoot.renderAsync(valid);
  let nameRejected = false;
  try { await Reflect.apply(duplicateRoot.execute, duplicateRoot, ['duplicate', undefined]); }
  catch (error) { if (!(error instanceof TypeError)) throw error; nameRejected = true; }
  if (!nameRejected || calls !== 0) throw Error('Plain JavaScript bypassed the typed dispatch boundary');
  if (await duplicateRoot.execute(first, undefined) !== 1) throw Error('Corrected tree did not recover');
} finally { await duplicateRoot.unmountAsync(); }
console.log('React server consumer passed');
