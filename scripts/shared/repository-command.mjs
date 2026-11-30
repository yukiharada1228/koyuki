import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';

const root = resolve(import.meta.dirname, '../..');

/** Run repository/example tooling, preserving the child's output and environment. */
export function run(command, args, cwd = root, env = process.env) {
  const result = spawnSync(command, args, {cwd, env, encoding:'utf8', maxBuffer:8 * 1024 * 1024});
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(result.stdout + result.stderr);
  return result.stdout;
}
