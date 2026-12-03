import assert from 'node:assert/strict';
import { once } from 'node:events';
import { SqliteTagRepository } from '../tags/sqlite.js';
import { transition } from '../../packages/koyuki/src/index.js';
import { createTagEvent } from '../tags/events.js';

const [, , path, label] = process.argv;
assert(path && label);
const repository = new SqliteTagRepository(path, { audit: { identity: () => ({
  actorId: 'authenticated-owner', operationId: label, definitionVersion: 'v1', occurredAt: '2026-12-04T00:00:00.000Z',
}) } });
try {
  const loaded = await repository.loadCreate({ groupId: 'g', label, icon: null }); assert(loaded.ok);
  const decision = transition(createTagEvent).run(loaded.value); assert(decision.ok);
  const go = once(process, 'message');
  assert(process.send); process.send('ready'); await go;
  console.log(JSON.stringify(await repository.saveCreated(decision.value)));
} finally { repository.close(); process.disconnect?.(); }
