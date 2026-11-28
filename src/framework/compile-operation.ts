import * as Effect from 'effect/Effect';
import * as Exit from 'effect/Exit';
import * as Cause from 'effect/Cause';
import { observeProgram, fromDomainResult, rememberResult, type EvaluationState } from './effect-runtime.js';
import type { RuntimeDefinition } from './engine-definition.js';
import type { OperationInvocation } from './operation-contract.js';
import { runOperation, type ExecutionScopeOptions } from './operation-runtime.js';
import { ExecutionAborted, type OperationExecutionOptions } from './execution-control.js';
import { bindDetailed, invokeDetailed, registerDetailed } from './instrumentation.js';
import { Workflow, describeDecision, type StageObserver, type StageStatus, type Trace } from './workflow.js';
import { ok, err, type Result } from './result.js';
import { observeEffect } from './observation.js';
import { snapshotData } from './snapshot.js';
import { collectPublications, type EventEnvelope } from './wiring.js';

/** Own private declaration interpretation and observation lifetime, never the scheduling. */
/** @internal */
export function compileOperation(definition: RuntimeDefinition, options?: ExecutionScopeOptions) {
  const { name, execute, replay } = definition;
  const load = definition.load;
  const detailedLoad = typeof load === 'function' ? undefined : bindDetailed(load);
  const save = definition.save.bind(definition);
  const emissions = definition.emits?.map(item => ({ event: item.event, project: item.project }));
  const lookup = replay?.lookup.bind(replay), resolveAfter = replay?.resolveAfter.bind(replay);
  const metadata = Object.freeze({ name, replay: !!replay, snapshotInput: !!emissions || !!replay });
  const perform = async (input: unknown, parent?: StageObserver, control?: OperationExecutionOptions) => {
    let active = true;
    const pending = new Set<(status: StageStatus) => void>();
    const once = (finish: (status: StageStatus) => void) => {
      let open = true;
      const close = (status: StageStatus) => { if (!open) return; open = false; pending.delete(close); finish(status); };
      pending.add(close); return close;
    };
    const observe: StageObserver | undefined = parent ? Object.assign((step: string, value: unknown) => {
      if (!active) return () => {};
      const receive = parent(step, value);
      const close = once(status => { if (status === 'aborted') receive.aborted?.(); else if (status === 'defect') receive.defect?.(); });
      return Object.assign((result: Result<unknown, unknown>) => { if (!active || !pending.has(close)) return; close(result.ok ? 'ok' : 'error'); receive(result); },
        { defect: () => close('defect'), aborted: () => close('aborted') });
    }, { publications: parent.publications, live: true as const, scope: (step: string) => active ? once(parent.scope?.(step) ?? (() => {})) : () => {} }) : undefined;
    const state: EvaluationState = { trace: [], plan: null };
    const observed = <O, E>(step: string, value: unknown, program: Effect.Effect<O, E>, record = true) => observeProgram(step, value, program, observe, state, record);
    const publications: EventEnvelope[] = [];
    const invocation: OperationInvocation = Object.freeze({
      interrupted(commitMayHaveCompleted: boolean, reason: unknown): never { throw new ExecutionAborted(name, commitMayHaveCompleted, reason); },
      snapshot(value: unknown) {
        const receive = replay ? observe?.('replay.snapshot', value) : undefined;
        try { const result = ok(snapshotData(value)); receive?.(result); return result; }
        catch (cause) {
          if (!replay) { receive?.defect?.(); throw cause; }
          const result = err({ kind: 'ReplayInputNotCloneable' as const }); receive?.(result); return result;
        }
      },
      get details() { return { trace: state.trace, plan: state.plan }; },
      load(request: unknown) {
        const program = typeof load !== 'function' && load.toEffect ? load.toEffect(request, observe, state)
          : Effect.promise(async () => {
            if (typeof load === 'function') return load(request);
            const report = await invokeDetailed(detailedLoad!, request, observe); state.trace.push(...report.trace); return report.result;
          }).pipe(Effect.flatMap(result => rememberResult(state, result)));
        return observed(`${name}:load`, request, program);
      },
      calculate(context: unknown) {
        if (execute instanceof Workflow) return execute.toEffect(context, observe, state).pipe(Effect.tap(value => Effect.sync(() => { state.plan = describeDecision(name, value); })));
        if (typeof execute === 'function') return observed(`${name}:execute`, context,
          Effect.sync(() => execute(context)).pipe(Effect.flatMap(result => rememberResult(state, result)), Effect.tap(value => Effect.sync(() => { state.plan = describeDecision(name, value); }))));
        if (execute.toEffect) return observed(`${name}:execute`, context, execute.toEffect(context, observe, state));
        // Opaque host adapters may expose only Promise reports. Koyuki runners
        // provide toEffect and compose in this fiber instead of starting another runtime.
        return observed(`${name}:execute`, context, Effect.promise(() => invokeDetailed(bindDetailed(execute), context, observe)).pipe(
          Effect.flatMap(report => { state.trace.push(...report.trace); state.plan = report.plan; return rememberResult(state, report.result); })));
      },
      commit(value: unknown, request: unknown) {
        return Effect.suspend(() => {
          const events = (emissions ?? []).map(item => Object.freeze({ id: crypto.randomUUID(), type: item.event.name, payload: snapshotData(item.project(value)) }));
          return observed(name, value, Effect.promise(() => save(value, request, snapshotData(events))).pipe(Effect.flatMap(result => rememberResult(state, result)))).pipe(
            Effect.tap(saved => Effect.sync(() => {
              if (!replay || (saved !== null && typeof saved === 'object' && 'kind' in saved && saved.kind === 'committed')) {
                publications.push(...events); collectPublications(parent, events);
              }
            })));
        });
      },
      lookup(request: unknown, phase: 'before' | 'after-error') {
        if (!lookup) throw new Error('ReplayNotConfigured');
        return observed(`replay.lookup:${phase}`, request, Effect.promise(async () => lookup(request)).pipe(Effect.flatMap(fromDomainResult)), false);
      },
      resolveAfter(error: unknown) {
        if (!resolveAfter) throw new Error('ReplayNotConfigured');
        const finish = observe?.scope?.('replay.resolve-after');
        try { const result = resolveAfter(error); finish?.('ok'); return result; }
        catch (cause) { finish?.('defect'); throw cause; }
      },
    });
    let terminal: StageStatus = 'defect';
    try {
      const report = await runOperation(metadata, input, invocation, control, options);
      terminal = report.result.ok ? 'ok' : 'error';
      return emissions ? { ...report, publications, deliveries: [] } : report;
    } catch (cause) { if (cause instanceof ExecutionAborted) terminal = 'aborted'; throw cause; }
    finally { active = false; for (const close of [...pending].reverse()) close(terminal); }
  };
  return { run: async (input: unknown) => (await perform(input)).result,
    runDetailed: registerDetailed((input: unknown, control?: OperationExecutionOptions) => perform(input, undefined, control), perform) };
}
