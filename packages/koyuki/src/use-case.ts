import { registerStructure, structureOf } from './structure.js';
import type { Result } from './result.js';
import type { Action, ActionLoad, ActionReport } from './action.js';
import { defineRequestTarget, type RequestExecution, type Step, type TransitionDefinition } from './model.js';
import { withReplay, type Execution, type ReplayBoundary } from './replay.js';
type AnyStep = Step<never, unknown, unknown>;
type Definition<I, C, LE, V, VE, T extends readonly AnyStep[], O, E, S, SE> = {
  operation: string;
  loadName?: string;
  load: ActionLoad<I, C, LE>;
  transition: TransitionDefinition<NoInfer<C>, V, VE, T, O, E>;
  save: (change: NoInfer<O>, execution: RequestExecution<NoInfer<I>>) => Promise<Result<S, SE>>;
};
export type ReplaySaveCheck<S> = [S] extends [Execution<unknown>] ? unknown : {
  readonly 'Koyuki: replay requires save to return Execution<Output>': never;
};
// Optional or union-valued configuration must expose both possible report formats.
export type SelectCommand<D, Plain, Replayed> = D extends { replay: infer R }
  ? [R] extends [undefined] ? Plain : undefined extends R ? Plain | Replayed : Replayed
  : 'replay' extends keyof D ? Plain | Replayed : Plain;
/** One signature keeps invalid plain declarations out of replay overload diagnostics. */
export function defineUseCase<I, C, LE, V, VE, const T extends readonly AnyStep[], O, E, S, SE, RE, const D extends object>(definition:
  D & Definition<I, C, LE, V, VE, T, O, E, S, SE> & {
    replay?: ReplayBoundary<NoInfer<I>, NoInfer<S> extends Execution<infer Output> ? Output : never, LE | VE | Extract<ReturnType<T[number]['rule']>, { ok: false }>['error'] | E | SE, RE> & ReplaySaveCheck<NoInfer<S>>;
  }
): SelectCommand<D,
  Readonly<Action<I, S, LE | VE | Extract<ReturnType<T[number]['rule']>, { ok: false }>['error'] | E | SE>>,
  Readonly<ReturnType<typeof withReplay<I, S extends Execution<infer Output> ? Output : never, LE | VE | Extract<ReturnType<T[number]['rule']>, { ok: false }>['error'] | E | SE, RE>>>
>;
/** A composition entry point, not another execution engine. Existing APIs remain usable. */
export function defineUseCase<I, C, LE, V, VE, const T extends readonly AnyStep[], O, E, S, SE, RE>(definition:
  Definition<I, C, LE, V, VE, T, O, E, S, SE> & {
    replay?: ReplayBoundary<I, unknown, LE | VE | Extract<ReturnType<T[number]['rule']>, { ok: false }>['error'] | E | SE, RE>;
  }): unknown {
  const command = defineRequestTarget({ operation: definition.operation, loadName: definition.loadName, load: definition.load, save: definition.save }).on(definition.transition);
  if (!definition.replay) return registerStructure({ run: command.run, runDetailed: command.runDetailed, toEffect: command.toEffect }, structureOf(command));
  // The public signature proves S is Execution<Output>. Erase that envelope only at composition.
  return withReplay(command as unknown as {
    run(input: I): Promise<Result<Execution<unknown>, LE | VE | Extract<ReturnType<T[number]['rule']>, { ok: false }>['error'] | E | SE>>;
    runDetailed(input: I): Promise<ActionReport<Execution<unknown>, LE | VE | Extract<ReturnType<T[number]['rule']>, { ok: false }>['error'] | E | SE>>;
  }, definition.replay);
}
