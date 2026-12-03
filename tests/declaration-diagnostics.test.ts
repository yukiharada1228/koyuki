import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describeFlow as describePublishedFlow } from 'koyuki';
import { describeFlow, workflow } from '../packages/koyuki/src/index.js';
import { tagModel } from './tags/model.js';
import { Repository } from './tags/repository.js';
import { createTagEvent } from './tags/events.js';
import { submission } from '../examples/react-server-expenses/application.js';
import { submitExpense } from '../examples/react-server-expenses/domain.js';

const cli = fileURLToPath(new URL('../scripts/check-declarations.mjs', import.meta.url));
function check(value: unknown) { return spawnSync(process.execPath, [cli, '--json', '-'], { encoding: 'utf8', input: JSON.stringify(value) }); }

test('CLI checks actual tag and expense metadata without loading or running their business operations', () => {
  const repository = new Repository();
  const tags = describeFlow(tagModel(repository).creation.on(createTagEvent));
  const save = tags.nodes.find(node => node.role === 'save'); assert(save);
  const operations = [{ name: save.name, flow: tags }, { name: submission.name, flow: describePublishedFlow(submitExpense) }];
  const result = check({ operations });
  assert.equal(result.status, 0, result.stderr); assert.deepEqual(JSON.parse(result.stdout), []);
  assert.deepEqual(repository.calls, []);
  const duplicate = check({ operations: [...operations, operations[1]] });
  assert.equal(duplicate.status, 1);
  const diagnostics: unknown = JSON.parse(duplicate.stdout);
  assert(Array.isArray(diagnostics)); assert(diagnostics.some((row: unknown) => row !== null && typeof row === 'object' && 'code' in row && 'path' in row && row.code === 'DuplicateOperationName' && row.path === '/operations/2/name'));
});

test('CLI reads data only and reports invalid JSON instead of evaluating application code', () => {
  const result = spawnSync(process.execPath, [cli, '-'], { encoding: 'utf8', input: 'throw new Error("business code executed")' });
  assert.equal(result.status, 2); assert.equal(result.stdout, ''); assert.match(result.stderr, /Cannot read declaration JSON/);
  let calls = 0;
  const declared = workflow('never-run', () => { calls++; throw new Error('not a metadata generator'); });
  const output = check({ operations: [{ name: 'pure.v1', flow: describeFlow(declared) }] });
  assert.equal(output.status, 0, output.stderr); assert.equal(calls, 0);
});
