// Development maintenance tool: invoke with `npx tsx upgrade/cli.mjs ...`.
// No remote bindings, default DB path or business HTTP endpoint.
import { getPlatformProxy } from 'wrangler';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';
import { stopExpenseWrites, planExpenseUpgrade, applyExpenseUpgrade, resumeExpenseWrites, resumeLegacyWrites } from './migration.ts';
const args = process.argv.slice(2), command = args[0];
function option(name) { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; }
const persist = option('--persist-to'), planFile = option('--plan');
if (!persist || !['stop', 'plan', 'apply', 'resume', 'resume-legacy'].includes(command) || (['plan', 'apply'].includes(command) && !planFile)) {
  throw new Error('Use stop|plan|apply|resume|resume-legacy --persist-to /explicit/local-copy/v3 [--plan /plan.json]. Stop ingress and back up first.');
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const proxy = await getPlatformProxy({ configPath: resolve(root, 'wrangler.jsonc'), remoteBindings: false, envFiles: [], persist: { path: resolve(persist) } });
try {
  const db = proxy.env.DB;
  if (command === 'stop') { await stopExpenseWrites(db); console.log('Expense writes stopped at DB boundary.'); }
  if (command === 'plan') {
    const plan = await planExpenseUpgrade(db);
    writeFileSync(planFile, JSON.stringify(plan, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    console.log(`Validated ${plan.entries.length} rows; model=${plan.model}. Plan contains business data; keep it private.`);
  }
  if (command === 'apply') console.log(await applyExpenseUpgrade(db, JSON.parse(readFileSync(planFile, 'utf8'))));
  if (command === 'resume-legacy') { await resumeLegacyWrites(db); console.log('Restored model 7 backup writes enabled. No downgrade performed.'); }
  if (command === 'resume') { await resumeExpenseWrites(db); console.log('Model 8 writes enabled. Legacy operation writes remain rejected.'); }
} finally { await proxy.dispose(); }
