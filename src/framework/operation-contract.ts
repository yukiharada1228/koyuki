import type * as Effect from 'effect/Effect';
import type { Result } from './result.js';
import type { ActionReport } from './action.js';
import type { OperationReport } from './execution.js';
import type { Receipt } from './replay.js';
import type { OperationExecutionOptions } from './execution-control.js';
/** Immutable metadata, not the underlying JSX/Workflow/Resource objects. */
/** @internal */
export interface OperationMetadata {
  readonly name: string;
  readonly replay: boolean;
  readonly snapshotInput: boolean;
}
/** Request-owned capabilities. The host interprets declarations and records diagnostics.
 * An interpreter controls sequencing, expected failure propagation and interruption.
 * Values are erased only after defineOperation has checked every connection.
 */
/** @internal */
export interface OperationInvocation {
  interrupted(commitMayHaveCompleted: boolean, reason: unknown): never;
  snapshot(input: unknown): Result<unknown, { readonly kind: 'ReplayInputNotCloneable' }>;
  readonly details: Readonly<{ trace: readonly import('./workflow.js').Trace[]; plan: unknown }>;
  load(input: unknown): Effect.Effect<unknown, unknown>;
  calculate(context: unknown): Effect.Effect<unknown, unknown>;
  commit(value: unknown, request: unknown): Effect.Effect<unknown, unknown>;
  lookup(request: unknown, phase: 'before' | 'after-error'): Effect.Effect<Receipt<unknown>, unknown>;
  resolveAfter(error: unknown): boolean;
}
