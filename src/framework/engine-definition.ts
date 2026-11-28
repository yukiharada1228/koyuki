import type { EffectExecutable } from './effect-runtime.js';
import type { ActionLoad, ActionReport } from './action.js';
import type { Rule, Workflow } from './workflow.js';
import type { Result } from './result.js';
import type { ReplayBoundary } from './replay.js';
import type { EventEnvelope, Emission } from './wiring.js';
// Internal checked declaration shape interpreted into the sole Effect program.
export type Definition<I, C, LE, O, DE, S, SE> = {
  name: string;
  load: ActionLoad<I, C, LE>;
  execute: Rule<NoInfer<C>, O, DE> | (Workflow<C, O, DE> & { readonly run: Rule<NoInfer<C>, O, DE> })
    | ({ readonly runDetailed: (input: NoInfer<C>) => Promise<ActionReport<O, DE>> });
  save: (value: NoInfer<O>, request: NoInfer<I>, events: readonly EventEnvelope[]) => Promise<Result<S, SE>>;
  emits?: readonly Emission<NoInfer<O>>[];
};
/** @internal */
export type RuntimeDefinition = Definition<unknown, unknown, unknown, unknown, unknown, unknown, unknown> & {
  execute: Definition<unknown, unknown, unknown, unknown, unknown, unknown, unknown>['execute'] & EffectExecutable<unknown, unknown, unknown>;
  replay?: ReplayBoundary<unknown, unknown, unknown, unknown>;
};
