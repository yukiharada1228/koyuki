/** @jsxRuntime automatic */
/** @jsxImportSource react */
import { createContext, useContext, useMemo } from 'react';
import { createServerRoot, defineServerOperation, type ServerOperationDefinition } from 'koyuki/react-server';
import { bindMutation, defineAction, withReplay, ok, type Workflow } from 'koyuki';
import { submitExpense, approveExpense, withdrawExpense, type Actor, type Request, type Change, type Loaded, type RuleError, type SubmissionError, type ApprovalError, type WithdrawalError } from './domain.js';
import type { ExpenseRepository, Scope, Notification } from './ports.js';
const Repository = createContext<ExpenseRepository | null>(null);
const AuthenticatedActor = createContext<Actor | null>(null);
const Notify = createContext<(event: Notification) => Promise<void>>(async () => {});
export function createExpenseCommand<E extends RuleError>(repository: ExpenseRepository, scope: Scope, rule: Workflow<Loaded, Change, E>) {
  const mutation = bindMutation({ operation: scope.operation, workflow: rule, save: change => repository.save(change, scope) });
  const action = defineAction({
    loadName: 'expense.load',
    load: async (request: Request) => {
      const loaded = await repository.load(request);
      return loaded.ok ? ok({ expense: loaded.value, request, actor: scope.actor, approvalLimit: scope.approvalLimit } satisfies Loaded) : loaded;
    },
    mutation,
  });
  return withReplay(action, {
    lookup: request => repository.lookup(request, scope),
    resolveAfter: error => error === 'Conflict' || error === 'InvalidState' || error === 'StorageUnavailable',
  });
}
export type ExpenseReport<E extends RuleError = RuleError> = Awaited<ReturnType<ReturnType<typeof createExpenseCommand<E>>['runDetailed']>> & {
  readonly deliveryFailures: readonly unknown[];
};
export const submission = defineServerOperation<Request, Promise<ExpenseReport<SubmissionError>>>('expense.submit.v1');
export const approval = defineServerOperation<Request, Promise<ExpenseReport<ApprovalError>>>('expense.approve.v1');
export const withdrawal = defineServerOperation<Request, Promise<ExpenseReport<WithdrawalError>>>('expense.withdraw.v1');
type Operation<E extends RuleError> = ServerOperationDefinition<Request, Promise<ExpenseReport<E>>>;
function requireApprovalLimit(value: number) {
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error('Invalid approval limit');
}

function useExpenseCommand<E extends RuleError>(operation: Operation<E>, rule: Workflow<Loaded, Change, NoInfer<E>>, approvalLimit: number) {
  const repository = useContext(Repository), actor = useContext(AuthenticatedActor), notify = useContext(Notify);
  if (!repository || !actor) throw new Error('Expenses requires Repository and authenticated Actor Providers');
  const command = useMemo(() => createExpenseCommand(repository, { operation: operation.name, actor, approvalLimit }, rule),
    [repository, actor, operation, rule, approvalLimit]);
  return async (input: Request): Promise<ExpenseReport<E>> => {
    const report = await command.runDetailed(input);
    const deliveryFailures = report.result.ok ? await repository.deliver(input, notify) : [];
    return { ...report, deliveryFailures };
  };
}
function ExpenseOperation<E extends RuleError>({ operation, rule, approvalLimit }: { operation: Operation<E>; rule: Workflow<Loaded, Change, NoInfer<E>>; approvalLimit: number }) {
  const execute = useExpenseCommand(operation, rule, approvalLimit);
  return <operation.Component onExecute={execute} />;
}
function Expenses({ approvalLimit }: { approvalLimit: number }) {
  return <>
    <ExpenseOperation operation={submission} rule={submitExpense} approvalLimit={approvalLimit} />
    <ExpenseOperation operation={approval} rule={approveExpense} approvalLimit={approvalLimit} />
    <ExpenseOperation operation={withdrawal} rule={withdrawExpense} approvalLimit={approvalLimit} />
  </>;
}
/** Compose this service with other business components in an owned React root. */
export function ExpenseService({ repository, actor, notify, approvalLimit = 10000 }: {
  readonly repository: ExpenseRepository;
  readonly actor: Actor;
  readonly notify: (event: Notification) => Promise<void>;
  readonly approvalLimit?: number;
}) {
  requireApprovalLimit(approvalLimit);
  return <Repository.Provider value={repository}>
    <AuthenticatedActor.Provider value={actor}>
      <Notify.Provider value={notify}><Expenses approvalLimit={approvalLimit} /></Notify.Provider>
    </AuthenticatedActor.Provider>
  </Repository.Provider>;
}
export async function startExpenseService(repository: ExpenseRepository, actor: Actor,
  notify: (event: Notification) => Promise<void>, approvalLimit?: number) {
  if (approvalLimit !== undefined) requireApprovalLimit(approvalLimit);
  const root = createServerRoot();
  try {
    await root.renderAsync(<ExpenseService repository={repository} actor={actor} notify={notify} approvalLimit={approvalLimit} />);
    return root;
  } catch (error) {
    await root.unmountAsync();
    throw error;
  }
}
