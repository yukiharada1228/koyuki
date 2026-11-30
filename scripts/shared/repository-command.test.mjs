import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {run} from './repository-command.mjs';

test('defaults to the repository and inherits the calling environment', () => {
  const observed = JSON.parse(run(process.execPath, ['-e', 'console.log(JSON.stringify({cwd:process.cwd(),path:process.env.PATH}))']));
  assert.equal(observed.cwd, resolve(import.meta.dirname, '../..'));
  assert.equal(observed.path, process.env.PATH);
});

test('supports explicit consumer directories and environments', () => {
  const directory = mkdtempSync(join(tmpdir(), 'koyuki-command-'));
  try {
    const observed = JSON.parse(run(process.execPath, ['-e', 'console.log(JSON.stringify({cwd:process.cwd(),mode:process.env.NODE_ENV}))'], directory, {...process.env,NODE_ENV:'production'}));
    assert.equal(observed.cwd, realpathSync(directory));
    assert.equal(observed.mode, 'production');
  } finally { rmSync(directory, {recursive:true}); }
});

test('keeps stdout and stderr when the command exits unsuccessfully', () => {
  assert.throws(() => run(process.execPath, ['-e', "process.stdout.write('before');process.stderr.write('failure');process.exitCode=7"]), {message:'beforefailure'});
});

test('preserves the cause when no child can be started', () => {
  assert.throws(() => run('/koyuki-does-not-exist/executable', []), {code:'ENOENT'});
});

test('retains the larger output budget used by example verifiers', () => {
  const size = 2 * 1024 * 1024;
  assert.equal(run(process.execPath, ['-e', 'process.stdout.write("x".repeat(2*1024*1024))']).length, size);
});
