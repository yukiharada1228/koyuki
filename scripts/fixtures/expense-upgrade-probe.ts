// Test-only maintenance bridge. Never imported by the production Worker.
import * as v from 'valibot';
import { stopExpenseWrites, planExpenseUpgrade, applyExpenseUpgrade, resumeExpenseWrites, resumeLegacyWrites } from './upgrade/migration.js';
export default {
  async fetch(request, env) {
    try {
      const action = new URL(request.url).pathname;
      if (action === '/stop') { await stopExpenseWrites(env.DB); return Response.json({ stopped: true }); }
      if (action === '/plan') return Response.json(await planExpenseUpgrade(env.DB));
      if (action === '/apply-plan' && request.method === 'POST') {
        const plan = v.parse(v.strictObject({ model: v.picklist([7, 8]), entries: v.array(v.strictObject({ id: v.string(), version: v.number(), value: v.string(), next: v.string() })) }), await request.json());
        // Test-only transport; apply compares the supplied snapshot against a freshly validated plan.
        return Response.json({ result: await applyExpenseUpgrade(env.DB, plan) });
      }
      if (action === '/apply') return Response.json({ result: await applyExpenseUpgrade(env.DB, await planExpenseUpgrade(env.DB)) });
      if (action === '/resume-legacy') { await resumeLegacyWrites(env.DB); return Response.json({ resumedLegacy: true }); }
      if (action === '/resume') { await resumeExpenseWrites(env.DB); return Response.json({ resumed: true }); }
      return new Response(null, { status: 404 });
    } catch (cause) { return Response.json({ error: cause instanceof Error ? cause.message : 'Unexpected' }, { status: 500 }); }
  },
} satisfies ExportedHandler<Env>;
