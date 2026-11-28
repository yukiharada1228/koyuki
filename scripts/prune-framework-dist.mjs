import { existsSync, readdirSync, mkdirSync, mkdtempSync, renameSync } from 'node:fs';
import { resolve, join } from 'node:path';
const root = resolve(import.meta.dirname, '..'), output = join(root, 'dist');
if (!existsSync(output)) process.exit(0);
const stale = readdirSync(output).filter(name => /(?:\.js|\.d\.ts)$/.test(name) && !existsSync(join(root, 'src/framework', name.replace(/(?:\.js|\.d\.ts)$/, '.ts'))));
if (stale.length) {
  mkdirSync(join(root, 'artifacts'), { recursive: true });
  const archive = mkdtempSync(join(root, 'artifacts/orphaned-framework-dist-'));
  for (const name of stale) renameSync(join(output, name), join(archive, name));
  console.log(`Archived obsolete build outputs outside package: ${stale.join(', ')}`);
}
