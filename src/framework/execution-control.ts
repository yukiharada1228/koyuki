/** Per invocation, never stored in Context or in a shared engine. */
export interface OperationExecutionOptions { readonly signal?: AbortSignal }
/** Cancellation is distinct from domain failures and unexpected defects. */
export class ExecutionAborted extends Error {
  readonly name = 'ExecutionAborted';
  constructor(readonly operation: string, readonly commitMayHaveCompleted: boolean, readonly reason: unknown) {
    super(`ExecutionAborted:${operation}`);
  }
}
