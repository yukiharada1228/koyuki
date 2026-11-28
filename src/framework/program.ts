import { notificationChannel } from './notification-channel.js';
import * as Ref from 'effect/Ref';
import * as Effect from 'effect/Effect';
import * as Semaphore from 'effect/Semaphore';
import * as Queue from 'effect/Queue';
import { runPromise, runSync } from './effect-runtime.js';
import { snapshotData } from './snapshot.js';
import { ok, err, type Result } from './result.js';
import { executionSession, type ExecutionOptions, type ExecutionContext } from './execution.js';
export interface Command<M> { readonly name: string; readonly execute: () => Promise<M> }
export interface Update<S, M> { readonly state: S; readonly commands: readonly Command<M>[] }
export const next = <S, M = never>(state: S, ...commands: Command<M>[]): Update<S, M> => ({ state, commands });
/** Builds a command description. IO starts only when the runtime executes it. */
export function effect<I, O, M>(name: string, perform: (input: I) => Promise<O>, message: (output: O) => M) {
  return (input: I): Command<M> => ({ name, execute: async () => message(await perform(input)) });
}
export interface ProgramSnapshot<S, V> { readonly revision: number; readonly state: S; readonly view: V }
export interface ProgramTrace { readonly revision: number; readonly kind: 'event' | 'command'; readonly name: string; readonly status: 'ok' | 'error' }
/** One in-process Elm-style event loop. Not a durable job runner. */
export function defineProgram<S, M extends { type: string }, E, V>(definition: {
  init: () => Update<S, M>;
  update: (state: S, event: M) => Result<Update<S, M>, E>;
  view: (state: S) => V;
}) {
  return {
    init: definition.init, update: definition.update, view: definition.view,
    async start(options?: ExecutionOptions) {
      const executions = executionSession(options);
      const initialContext = executions.create('@init');
      initialContext?.emit({ kind: 'queued' }); initialContext?.emit({ kind: 'started' });
      const initialSpan = initialContext?.observe.scope?.('program.init');
      let initial: Update<S, M>;
      let state: S;
      try { initial = definition.init(); state = snapshotData(initial.state); initialSpan?.('ok'); }
      catch (cause) { initialSpan?.('defect'); initialContext?.emit({ kind: 'completed', status: 'defect' }); throw cause; }
      const stateRef = Ref.makeUnsafe(state);
      let revision = 0;
      const history: ProgramTrace[] = [];
      const dispatchLock = Semaphore.makeUnsafe(1);
      const snapshot = (): ProgramSnapshot<S, V> => ({ revision, state: snapshotData(Ref.getUnsafe(stateRef)), view: definition.view(snapshotData(Ref.getUnsafe(stateRef))) });
      function commit(value: S, name: string, context?: ExecutionContext): void {
        const finish = context?.observe.scope?.('program.accept');
        let owned: S;
        try { owned = snapshotData(value); }
        catch (cause) { finish?.('defect'); history.push({ revision, kind: 'event', name, status: 'error' }); throw cause; }
        history.push({ revision, kind: 'event', name, status: 'ok' });
        runSync(Ref.set(stateRef, owned)); revision++;
        finish?.('ok');
      }
      function update(message: M, context?: ExecutionContext) {
        const finish = context?.observe.scope?.(`program.update:${message.type}`);
        try { const result = definition.update(snapshotData(Ref.getUnsafe(stateRef)), message); finish?.(result.ok ? 'ok' : 'error'); return result; }
        catch (cause) { finish?.('defect'); throw cause; }
      }
      function settle(commands: readonly Command<M>[], context?: ExecutionContext): Effect.Effect<void> {
        return Effect.gen(function* () {
          const queue = yield* Queue.unbounded<Command<M>>();
          yield* Queue.offerAll(queue, commands);
          let pending = commands.length, count = 0;
          yield* Effect.whileLoop({ while: () => pending > 0, body: () => Effect.gen(function* () {
            if (++count > 100) throw new Error('ProgramCommandLimit');
            const command = yield* Queue.take(queue); pending--;
            const finish = context?.observe.scope?.(command.name);
            const message = yield* Effect.promise(async () => {
              try { const message = await command.execute(); finish?.('ok'); return message; }
              catch (cause) { finish?.('defect'); history.push({ revision, kind: 'command', name: command.name, status: 'error' }); throw cause; }
            });
            history.push({ revision, kind: 'command', name: command.name, status: 'ok' });
            const result = update(message, context);
            if (!result.ok) { history.push({ revision, kind: 'event', name: message.type, status: 'error' }); throw new Error('RejectedCommandMessage', { cause: result.error }); }
            commit(result.value.state, message.type, context); publish();
            yield* Queue.offerAll(queue, result.value.commands); pending += result.value.commands.length;
          }), step: () => {} });
        });
      }
      const listeners = notificationChannel<void>();
      function notify(listener: (value: ProgramSnapshot<S, V>) => void) {
        const pending: unknown = listener(snapshot());
        // Start presentation synchronously. Handle returned rejections without
        // waiting for callbacks or changing the accepted command sequence.
        if (pending !== undefined) void Promise.resolve(pending).catch(() => {});
      }
      function publish() {
        listeners.publish(undefined);
      }
      try { await runPromise(settle(initial.commands, initialContext)); initialContext?.emit({ kind: 'completed', status: 'ok', revision }); }
      catch (cause) { initialContext?.emit({ kind: 'completed', status: 'defect', revision }); throw cause; }
      return {
        snapshot,
        trace: () => snapshotData(history),
        subscribeExecution: executions.subscribe,
        subscribe(listener: (value: ProgramSnapshot<S, V>) => void) {
          // Deliver the initial value before retaining a subscriber that may throw.
          notify(listener); return listeners.subscribe(() => notify(listener), listener);
        },
        dispatch(event: M, expectedRevision?: number): Promise<Result<ProgramSnapshot<S, V>, E | { kind: 'StaleRevision' }>> {
          // Take ownership at dispatch, before earlier commands release the queue.
          // Preserve the Promise rejection contract for non-cloneable events.
          let received: M;
          try { received = snapshotData(event); }
          catch (error) { return Promise.reject(error); }
          const context = executions.create(received.type);
          const program = Effect.suspend(() => {
            context?.emit({ kind: 'started' });
            const finish = context?.observe.scope?.('program.dispatch');
            return Effect.gen(function* () {
              if (expectedRevision !== undefined && expectedRevision !== revision) {
                finish?.('error'); context?.emit({ kind: 'completed', status: 'rejected', revision });
                return err({ kind: 'StaleRevision' as const });
              }
              const name = received.type, result = update(received, context);
              if (!result.ok) {
                history.push({ revision, kind: 'event', name, status: 'error' });
                finish?.('error'); context?.emit({ kind: 'completed', status: 'error', revision }); return result;
              }
              commit(result.value.state, name, context); publish();
              yield* settle(result.value.commands, context);
              const value = snapshot(); finish?.('ok'); context?.emit({ kind: 'completed', status: 'ok', revision }); return ok(value);
            }).pipe(Effect.onExit(exit => Effect.sync(() => {
              if (exit._tag === 'Failure') { finish?.('defect'); context?.emit({ kind: 'completed', status: 'defect', revision }); }
            })));
          });
          // Reserve the semaphore before notifying observers: a reentrant dispatch
          // must queue behind this accepted request. Preserve the Promise API's
          // microtask start boundary rather than yielding a whole scheduler turn.
          const task = runPromise(dispatchLock.withPermit(Effect.andThen(Effect.promise(() => Promise.resolve()), program)));
          context?.emit({ kind: 'queued' });
          return task;
        },
      };
    },
  };
}
