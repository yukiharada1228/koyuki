import { existsSync, readdirSync, mkdirSync, mkdtempSync, renameSync } from 'node:fs';
import { resolve, join } from 'node:path';
const root = resolve(import.meta.dirname, '..'), output = join(root, 'dist');
if (existsSync(output)) {
  const stale = readdirSync(output, { withFileTypes: true })
    .filter(entry => (entry.isFile() || entry.isSymbolicLink()) && /\.(?:js|d\.ts)$/.test(entry.name))
    .map(entry => entry.name)
    .filter(name => !existsSync(join(root, 'packages/koyuki/src', name.replace(/\.(?:js|d\.ts)$/, '.ts'))));
  if (stale.length) {
    const history = join(root, 'artifacts/distribution-builds');
    mkdirSync(history, { recursive: true });
    const archive = mkdtempSync(join(history, 'retired-'));
    // Move out of the package without destroying generated evidence or replacing an earlier archive.
    for (const name of stale) renameSync(join(output, name), join(archive, name));
    console.log(`Preserved ${stale.length} obsolete generated files at ${archive}`);
  }
}
