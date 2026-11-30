/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { createContext, useContext } from 'react';
import { createServerRoot, defineServerOperation } from 'koyuki/react-server';
import { submit } from './react-server-domain.js';

type Input = Omit<Parameters<typeof submit.run>[0], 'actor'>;
const Actor = createContext<string | null>(null);
export const submission = defineServerOperation<Input, ReturnType<typeof submit.run>>('expense.submit.v1');

function useActor() {
  const actor = useContext(Actor);
  if (actor === null) throw new Error('Authenticated actor is required');
  return actor;
}

function Expenses() {
  const actor = useActor();
  return <submission.Component onExecute={input => submit.run({ ...input, actor })} />;
}

function ExpenseService({ actor }: { readonly actor: string }) {
  return <Actor.Provider value={actor}><Expenses /></Actor.Provider>;
}

export async function submitForActor(actor: string, amount: number) {
  const app = createServerRoot();
  try {
    await app.renderAsync(<ExpenseService actor={actor} />);
    return await app.execute(submission, { amount });
  } finally {
    await app.unmountAsync();
  }
}
