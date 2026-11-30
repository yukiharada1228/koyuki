import { registerStructure, structureOf, structureSequence, structureStep, loadStructure } from './structure.js';
import { captureLoad, requestAction, type Action, type ActionLoad } from './action.js';
// Internal composition shared by declared transitions and the unpublished API study.
import type { Result } from './result.js';
import type { Workflow } from './workflow.js';
import { defineCommand } from './command.js';
import { withReplay, type Execution, type Receipt } from './replay.js';
import type { GroupExecution } from './use-case-group.js';
import type { ReplaySaveCheck, SelectCommand } from './use-case.js';
type Value<S> = S extends Execution<infer O> ? O : never;
/** Stable identities belong to declarations, before receipt or business IO begins. */
export function createOperationResolver<N extends string>(resolve: (name: N) => string) {
  const ids = new Map<N, string>(), used = new Set<string>();
  return (name: N): string => {
    const known = ids.get(name);
    if (known !== undefined) return known;
    const id = resolve(name);
    if (typeof id !== 'string' || id.length === 0 || id.trim() !== id) throw new TypeError('InvalidOperationId');
    if (used.has(id)) throw new TypeError('DuplicateOperationId');
    ids.set(name, id); used.add(id);
    return id;
  };
}
export function createGroupRuntime<N extends string, I, O, S, SE, RE, const D extends object>(definition: D & {
  operation: (name: N) => string;
  save: (change: O, execution: GroupExecution<N, I>) => Promise<Result<S, SE>>;
  replay?: {
    lookup: (execution: GroupExecution<N, I>) => Result<Receipt<Value<S>>, RE> | Promise<Result<Receipt<Value<S>>, RE>>;
    resolveAfter: readonly string[] | ((error: unknown) => boolean);
  } & ReplaySaveCheck<NoInfer<S>>;
}) {
  const operation = createOperationResolver(definition.operation), save = definition.save;
  const lookup = definition.replay?.lookup;
  const recovery = definition.replay?.resolveAfter;
  const tags = Array.isArray(recovery) ? new Set<string>(recovery) : null;
  const resolveAfter = (error: unknown): boolean => typeof recovery === 'function' ? recovery(error)
    : !!tags && typeof error === 'object' && error !== null && 'kind' in error && typeof error.kind === 'string' && tags.has(error.kind);
  return {
    on<J extends I, C, LE, DE>(name: N, entry: {
      loadName?: string;
      load: ActionLoad<J, C, LE>;
      decide: Workflow<NoInfer<C>, NoInfer<O>, DE>;
    }): SelectCommand<D, Readonly<Action<J, S, LE | DE | SE>>, Readonly<ReturnType<typeof withReplay<J, S extends Execution<infer Output> ? Output : never, LE | DE | SE, RE>>>> {
      const id = operation(name), load = captureLoad(entry.load), loadName = entry.loadName, decide = entry.decide;
      const context = (request: J): GroupExecution<N, J> => Object.freeze({ name, operation: id, request });
      const forRequest = (request: J) => defineCommand({ operation: id, loadName, load,
        decide, save: (change: O) => save(change, context(request)) });
      const command = registerStructure(requestAction(forRequest), structureSequence(loadStructure(load, loadName ?? `${id}:load`), structureOf(decide), structureStep(id, 'save')));
      // The public definition checks the persisted Execution envelope when replay is enabled.
      const result = lookup ? withReplay(command as unknown as {
        run(input: J): Promise<Result<Execution<Value<S>>, LE | DE | SE>>;
        runDetailed(input: J): Promise<import('./action.js').ActionReport<Execution<Value<S>>, LE | DE | SE>>;
      }, { lookup: (request: J) => lookup(context(request)), resolveAfter }) : command;
      return result as SelectCommand<D, Readonly<Action<J, S, LE | DE | SE>>, Readonly<ReturnType<typeof withReplay<J, S extends Execution<infer Output> ? Output : never, LE | DE | SE, RE>>>>;
    },
  };
}
