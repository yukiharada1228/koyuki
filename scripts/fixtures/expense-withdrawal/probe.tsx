// Local verification only. Production entry remains worker.ts.
import * as v from 'valibot';
import worker from './worker.js';
import { ActorSchema, RequestSchema, withdrawExpense } from './domain.js';
import { createExpenseApp, withdrawal } from './application.js';
import { D1Expenses } from './repository.js';
import { loseCommitResponse } from './faults.js';
import { createSharedApplication, sharedWithdrawal } from './shared-application.js';
export default {
  async fetch(request, env, context) {
    const path = new URL(request.url).pathname;
    if (path === '/__test/shared') {
      const repositories = new Map([['east' as const, new D1Expenses(env.DB)], ['west' as const, new D1Expenses(env.WEST)]]);
      const app = createSharedApplication(repositories);
      const input = v.parse(RequestSchema, { id: 'shared', requestId: 'same', expectedVersion: 1 });
      const results = await Promise.all([
        app.execute(sharedWithdrawal, { tenant: 'east', actor: v.parse(ActorSchema, { id: 'employee' }), request: { ...input, reason: 'East request' } }),
        app.execute(sharedWithdrawal, { tenant: 'west', actor: v.parse(ActorSchema, { id: 'outsider' }), request: { ...input, reason: 'West request' } }),
      ]);
      return Response.json(results);
    }
    if (path === '/__test/ack' || path === '/__test/unavailable') {
      const fault = loseCommitResponse(env.DB, path.endsWith('/unavailable'));
      const app = createExpenseApp(new D1Expenses(fault.database), v.parse(ActorSchema, { id: 'employee' }));
      const result = await app.execute(withdrawal, v.parse(RequestSchema, await request.json()));
      return Response.json({ result, evidence: fault.evidence }, { status: result.ok ? 200 : 503 });
    }
    if (path === '/__test/trace') {
      const actor = v.parse(ActorSchema, { id: 'employee' });
      const input = v.parse(RequestSchema, { id: 'trace', requestId: 'trace', expectedVersion: 1 });
      const repository = new D1Expenses(env.DB);
      const loaded = await repository.load(input, actor);
      if (!loaded.ok) throw new Error('TraceLoadFailed');
      const pure = withdrawExpense.run(loaded.value);
      const app = createExpenseApp(repository, actor);
      let finished = false, live = false;
      const unsubscribe = app.subscribeExecution(event => {
        if (!finished && event.kind === 'span-completed' && event.step === 'authorize-withdrawal') live = true;
      });
      try {
        const report = await app.executeDetailed(withdrawal, input, {
          input: (value, step) => {
            const selected = v.safeParse(v.object({ expense: v.object({ version: v.number() }) }), value);
            return { step, version: selected.success ? selected.output.expense.version : null };
          },
          result: result => {
            const selected = result.ok ? v.safeParse(v.object({ next: v.object({ kind: v.string() }) }), result.value) : null;
            return { ok: result.ok, kind: selected?.success ? selected.output.next.kind : null };
          },
        });
        finished = true;
        return Response.json({ report, live, pure });
      } finally { unsubscribe(); }
    }
    return worker.fetch(request, env, context);
  },
  scheduled: worker.scheduled,
} satisfies ExportedHandler<Env>;
