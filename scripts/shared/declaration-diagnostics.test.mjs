import test from 'node:test';
import assert from 'node:assert/strict';
import { declarationDiagnostics } from './declaration-diagnostics.mjs';
const step = { id: 'n0', kind: 'step', name: 'validate', role: 'rule' };
const flow = { schema: 'koyuki.flow.v1', semantics: 'declared-composition', nodes: [step], edges: [] };

test('diagnostics locate duplicate definitions and unregistered references', () => {
  const diagnostics = declarationDiagnostics({ operations: [{ name: 'submit.v1', flow }, { name: 'submit.v1', flow, references: ['missing'] }] });
  assert.deepEqual(diagnostics.map(({ code, path }) => ({ code, path })), [
    { code: 'DuplicateOperationName', path: '/operations/1/name' }, { code: 'UnregisteredOperation', path: '/operations/1/references/0' },
  ]);
});
test('trace display-name ambiguity is a warning, not an invalid business connection', () => {
  const diagnostics = declarationDiagnostics({ operations: [{ name: 'constructor', flow: { ...flow, nodes: [step, { ...step, id: 'n1' }] } }] });
  assert.equal(diagnostics.length, 1); assert.equal(diagnostics[0].code, 'AmbiguousTraceName'); assert.equal(diagnostics[0].severity, 'warning');
});
test('incomplete declared branches, missing nodes and choices have actionable locations', () => {
  const branch = { id: 'b', name: 'route', kind: 'branch' };
  const diagnostics = declarationDiagnostics({ operations: [{ name: 'route.v1', flow: { ...flow, nodes: [branch, step], edges: [{ from: 'b', to: 'n0', choice: 'yes' }, { from: 'missing', to: 'n0' }] } }] });
  assert(diagnostics.some(d => d.code === 'MissingBranch' && d.message.includes('no')));
  assert(diagnostics.some(d => d.code === 'UnregisteredNode' && d.path.endsWith('/edges/1')));
});
test('valid metadata is not mutated and opaque implementations remain explicitly unverified', () => {
  const manifest = { operations: [{ name: 'a', flow, references: ['a'] }] }, before = structuredClone(manifest);
  assert.deepEqual(declarationDiagnostics(manifest), []); assert.deepEqual(manifest, before);
  assert.equal(declarationDiagnostics({ operations: [{ name: 'opaque' }] })[0].code, 'OpaqueOperation');
  assert.equal(declarationDiagnostics({ operations: [{ name: 'opaque', flow: { ...flow, nodes: [{ ...step, role: 'unknown' }] } }] })[0].code, 'OpaqueStep');
});
test('invalid manifest shapes are errors, not silent success', () => {
  for (const manifest of [null, [], {}, { operations: null }]) assert.equal(declarationDiagnostics(manifest)[0].code, 'InvalidManifest');
  assert.equal(declarationDiagnostics({ operations: [{ name: ' ' }] })[0].code, 'InvalidOperationName');
  assert.equal(declarationDiagnostics({ operations: [{ name: 'a', flow: {} }] })[0].code, 'InvalidFlow');
  assert.equal(declarationDiagnostics({ operations: [{ name: 'a', flow, references: 'b' }] })[0].code, 'InvalidReferences');
});
