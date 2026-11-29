import { createApplication, createContext, useContext, useResources, defineResource, defineOperation, Operation, emit } from 'koyuki';
import type { OperationIdentity, EventEnvelope } from 'koyuki';
import { withdrawal, expenseChanged, type ExpenseRepository, type StorageError } from './application.js';
import { withdrawExpense, type Request, type Actor, type Change } from './domain.js';
// This invocation is constructed by the authenticated host, never accepted as an HTTP body.
export interface TrustedInvocation { readonly tenant: 'east' | 'west'; readonly actor: Actor; readonly request: Request }
const Repositories = createContext<ReadonlyMap<TrustedInvocation['tenant'], ExpenseRepository>>();
const pending = defineResource('withdrawal.pending', () => {
  const repositories = useContext(Repositories);
  return (input: TrustedInvocation) => repository(repositories, input).load(input.request, input.actor);
});
function repository(repositories: ReadonlyMap<TrustedInvocation['tenant'], ExpenseRepository>, input: TrustedInvocation) {
  const selected = repositories.get(input.tenant);
  if (!selected) throw new Error('UnknownTrustedTenant');
  return selected;
}
function usePersistence({ name }: OperationIdentity) {
  const repositories = useContext(Repositories);
  return {
    emits: [emit(expenseChanged, (change: Change) => change.next)],
    save: (change: Change, input: TrustedInvocation, events: readonly EventEnvelope[]) => repository(repositories, input).save(name, change, input.request, input.actor, events),
    replay: {
      lookup: (input: TrustedInvocation) => repository(repositories, input).lookup(name, input.request, input.actor),
      resolveAfter: (error: StorageError | 'Forbidden' | 'InvalidState') => error === 'Conflict' || error === 'InvalidState' || error === 'StorageUnavailable',
    },
  };
}
// Reuse the stable business identity; this declaration is mounted in a separate tree.
export const sharedWithdrawal = defineOperation(withdrawal.name, operation => ({
  ...usePersistence(operation), load: useResources(pending), execute: withdrawExpense,
}));
export function createSharedApplication(repositories: ReadonlyMap<TrustedInvocation['tenant'], ExpenseRepository>) {
  return createApplication(<Repositories.Provider value={repositories}><Operation operation={sharedWithdrawal} /></Repositories.Provider>);
}
