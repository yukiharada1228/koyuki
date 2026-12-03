import { bindDetailed, invokeDetailed } from './instrumentation.js';
import type { Result } from './result.js';
import type { StageObserver, StageStatus, StageReceiver } from './workflow.js';

export interface ExecutionIdentity {
  readonly executionId: string;
  readonly parentSpanId?: string;
}
export type ExecutionEvent = {
  readonly executionId: string;
  readonly operation: string;
  readonly spanId: string;
  readonly parentSpanId?: string;
  readonly step: string;
  readonly phase: 'operation' | 'step' | 'scope';
} & (
  | { readonly kind: 'started'; readonly at: number }
  | { readonly kind: 'completed'; readonly at: number; readonly durationMs: number; readonly status: StageStatus }
);
type SpanMetadata = Pick<ExecutionEvent, 'executionId' | 'operation' | 'spanId' | 'parentSpanId' | 'step' | 'phase'>;
export type ExecutionSubscriber = (event: ExecutionEvent) => void | Promise<void>;

/** Correlate one detailed execution. Events contain metadata, never inputs, results or causes. */
export function observeOperation<I, R extends { readonly result: Result<unknown, unknown> }>(
  operation: { readonly name: string }, source: { readonly runDetailed: (input: I) => Promise<R> },
) {
  const name = operation.name;
  const valid = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.trim() === value;
  if (!valid(name)) throw new TypeError('Invalid observation operation');
  const perform = bindDetailed(source), subscribers = new Set<ExecutionSubscriber>();
  const emit = (event: ExecutionEvent) => {
    const owned = Object.freeze(event);
    for (const subscriber of [...subscribers]) {
      try { void Promise.resolve(subscriber(owned)).catch(() => {}); }
      catch { /* Diagnostic sinks cannot change an executed business outcome. */ }
    }
  };
  async function runDetailed(input: I, identity: ExecutionIdentity): Promise<R> {
    const executionId = identity.executionId, parentSpanId = identity.parentSpanId;
    if (!valid(executionId) || (parentSpanId !== undefined && !valid(parentSpanId))) throw new TypeError('Invalid execution identity');
    let sequence = 0;
    const active: { readonly metadata: SpanMetadata; readonly finish: (status: StageStatus) => void }[] = [];
    const begin = (step: string, phase: SpanMetadata['phase']) => {
      const parent = active.at(-1)?.metadata.spanId ?? parentSpanId;
      const metadata: SpanMetadata = Object.freeze({ executionId, operation: name, spanId: `${executionId}:${sequence++}`,
        ...(parent === undefined ? {} : { parentSpanId: parent }), step, phase });
      const start = performance.now();
      let ended = false;
      const finish = (status: StageStatus) => {
        if (ended) return;
        ended = true;
        const index = active.findIndex(span => span.metadata === metadata);
        if (index >= 0) active.splice(index, 1);
        const at = performance.now();
        emit({ ...metadata, kind: 'completed', at, durationMs: Math.max(0, at - start), status });
      };
      active.push({ metadata, finish }); emit({ ...metadata, kind: 'started', at: start });
      return finish;
    };
    const finish = begin(name, 'operation');
    const stage = (step: string): StageReceiver => {
      const complete = begin(step, 'step');
      return Object.assign((result: Result<unknown, unknown>) => complete(result.ok ? 'ok' : 'error'), {
        defect: () => complete('defect'), aborted: () => complete('aborted'),
      });
    };
    const observe: StageObserver = Object.assign(stage, { live: true as const, nested: true as const,
      scope: (step: string) => begin(step, 'scope') });
    try {
      const report = await invokeDetailed(perform, input, observe);
      finish(report.result.ok ? 'ok' : 'error'); return report;
    } catch (cause) {
      for (const span of [...active].reverse()) span.finish('defect');
      throw cause;
    }
  }
  return {
    runDetailed,
    run: async (input: I, identity: ExecutionIdentity): Promise<R['result']> => (await runDetailed(input, identity)).result,
    subscribe: (subscriber: ExecutionSubscriber) => {
      subscribers.add(subscriber);
      return () => { subscribers.delete(subscriber); };
    },
  };
}
