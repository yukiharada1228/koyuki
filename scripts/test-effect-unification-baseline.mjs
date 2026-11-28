import { readFileSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const root = resolve(import.meta.dirname, '..');
const artifact = resolve(root, readFileSync(join(root, 'artifacts/effect-unification-baseline-path.txt'), 'utf8').trim());
const workspace = join(artifact, 'extracted');
function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  assert.equal(result.status, 0, `${cmd} ${args.join(' ')}\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
}
mkdirSync(workspace); // Do not overwrite any prior baseline execution.
run('tar', ['-xzf', join(artifact, 'working-tree.tgz'), '-C', workspace], root);
symlinkSync(join(root, 'node_modules'), join(workspace, 'node_modules'));
run('npm', ['run', 'build:effect'], workspace);
const output = run('npx', ['tsx', '--test', 'src/effect-engine.test.tsx', 'src/effect-cancellation.test.tsx', 'src/effect-comparison.test.tsx', 'src/effect-shipping.test.tsx'], workspace);
writeFileSync(join(artifact, 'contract-results.txt'), output);
console.log(output);
console.log(`Pre-migration source and expectations executed without alteration: ${workspace}`);
console.log(run('shasum', ['-a', '256', '-c', join(artifact, 'protected-outputs.sha256')], root));
