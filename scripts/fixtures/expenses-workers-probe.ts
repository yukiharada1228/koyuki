// Test-only entry point: never included in the example's production Worker.
import * as v from 'valibot';
import worker from './worker.js';
import { ActorSchema, RequestSchema, submitExpense, managerOnlyPolicy } from './domain.js';
import { createExpenseApp, submission } from './application.js';
import { D1Expenses } from './repository.js';
import { loseCommitResponse } from './faults.js';
export default {
  async fetch(request, env, context) {
    const path = new URL(request.url).pathname;
    if (path === '/__fault/ack' || path === '/__fault/unavailable') {
      const fault = loseCommitResponse(env.DB, path.endsWith('/unavailable'));
      const input = v.parse(RequestSchema, await request.json());
      const app = createExpenseApp(new D1Expenses(fault.database), v.parse(ActorSchema, { id: 'employee' }));
      const result = await app.execute(submission, input);
      return Response.json({ result, evidence: fault.evidence }, { status: result.ok ? 200 : 503 });
    }
    if (path !== '/__probe') return worker.fetch(request, env, context);
    const repository = new D1Expenses(env.DB);
    const input = v.parse(RequestSchema, { id: 'trace', requestId: 'trace-request', expectedVersion: 1 });
    const actor = v.parse(ActorSchema, { id: 'employee' });
    const loaded = await repository.load(input, actor);
    if (!loaded.ok) throw new Error('ProbeLoadFailed');
    // Domain calculation can be called without building an Application.
    const pure = submitExpense.run({ loaded: loaded.value, policy: managerOnlyPolicy });
    if (!pure.ok) throw new Error('ProbeDomainFailed');
    const app = createExpenseApp(repository, actor);
    let finished = false, liveRule = false;
    const unsubscribe = app.subscribeExecution(event => {
      if (!finished && event.kind === 'span-completed' && event.step === 'check-owner') liveRule = true;
    });
    try {
      const result = await app.executeDetailed(submission, input, {
        input: (_value, step) => step,
        result: result => result.ok,
      });
      finished = true;
      return Response.json({ result: result.result, trace: result.attempt?.trace, observations: result.observations, liveRule, pure: pure.value.next.kind });
    } finally { unsubscribe(); }
  },
  scheduled: worker.scheduled,
} satisfies ExportedHandler<Env>;
