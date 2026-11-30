import { probe } from './public-api.js';
import { verifyExpenseLesson } from './expenses/verify.js';
import { verifyD1Contracts, recoverD1AfterRestart, raceD1FromHttp, inspectHttpRace } from './d1-contracts.js';

// Local test harness, not an authentication endpoint or a deployable application.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/d1/race') return Response.json(await raceD1FromHttp(env.DB, url.searchParams.get('scope') || '', url.searchParams.get('who') || ''));
    if (url.pathname === '/d1/race-state') return Response.json(await inspectHttpRace(env.DB, url.searchParams.get('scope') || ''));
    if (url.pathname === '/d1' || url.pathname === '/d1/recover') {
      const scope = url.searchParams.get('scope') || 'test';
      const report = await (url.pathname === '/d1' ? verifyD1Contracts(env.DB, scope) : recoverD1AfterRestart(env.DB, scope));
      return Response.json(report);
    }
    if (url.pathname === '/expenses') {
      const report = await verifyExpenseLesson();
      return Response.json({ saves: report.saves, delivered: report.delivered, approved: report.approved.kind, withdrawn: report.withdrawn.kind });
    }
    const actor = url.searchParams.get('actor');
    if (!actor || actor.length > 100) return new Response('Missing test actor', { status: 400 });
    const input = Number(url.searchParams.get('value') ?? 2);
    if (!Number.isSafeInteger(input) || input < 1) return new Response('Invalid test value', { status: 400 });
    const started = Date.now();
    const report = await probe(actor, input);
    return Response.json({ probe: 'koyuki-react-workers', ...report, started, ended: Date.now(),
      nodeGlobals: { process: typeof Reflect.get(globalThis, 'process'), Buffer: typeof Reflect.get(globalThis, 'Buffer') } });
  },
} satisfies ExportedHandler<Env>;
