/** Check data exported from declarations, without loading application modules. */
export function declarationDiagnostics(manifest) {
  const diagnostics = [];
  const report = (severity, code, path, message) => diagnostics.push({ severity, code, path, message });
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const name = value => typeof value === 'string' && value.length > 0 && value.trim() === value;
  if (!object(manifest) || !Array.isArray(manifest.operations)) {
    report('error', 'InvalidManifest', '/operations', 'Provide an operations array.'); return diagnostics;
  }
  const operations = new Map();
  for (const [index, operation] of manifest.operations.entries()) {
    const path = `/operations/${index}`;
    if (!object(operation) || !name(operation.name)) { report('error', 'InvalidOperationName', path + '/name', 'Use a nonempty name without surrounding whitespace.'); continue; }
    if (operations.has(operation.name)) report('error', 'DuplicateOperationName', path + '/name', `Reuse one operation declaration or rename it; first declared at ${operations.get(operation.name)}.`);
    else operations.set(operation.name, path + '/name');
  }
  for (const [index, operation] of manifest.operations.entries()) {
    if (!object(operation)) continue;
    const path = `/operations/${index}`;
    if (operation.references !== undefined) {
      if (!Array.isArray(operation.references)) report('error', 'InvalidReferences', path + '/references', 'Provide an array of referenced operation names.');
      else for (const [ref, target] of operation.references.entries()) if (!name(target) || !operations.has(target)) {
        report('error', 'UnregisteredOperation', `${path}/references/${ref}`, 'Register the referenced operation or correct this reference.');
      }
    }
    const flow = operation.flow;
    if (flow === undefined) { report('warning', 'OpaqueOperation', path + '/flow', 'No declared flow supplied; internal steps are not checked.'); continue; }
    if (!object(flow) || flow.schema !== 'koyuki.flow.v1' || flow.semantics !== 'declared-composition' || !Array.isArray(flow.nodes) || !Array.isArray(flow.edges)) {
      report('error', 'InvalidFlow', path + '/flow', 'Export this flow with describeFlow.'); continue;
    }
    const nodes = new Map(), labels = new Map();
    for (const [position, node] of flow.nodes.entries()) {
      const location = `${path}/flow/nodes/${position}`;
      if (!object(node) || !name(node.id) || !name(node.name) || !['step', 'branch', 'join'].includes(node.kind)) {
        report('error', 'InvalidNode', location, 'Provide a named step, branch or join with an ID.'); continue;
      }
      if (nodes.has(node.id)) report('error', 'DuplicateNodeId', location + '/id', 'Each node ID must be unique within this flow.');
      else nodes.set(node.id, { node, location });
      if (node.kind !== 'join') {
        const names = node.kind === 'branch' ? [node.name + ':yes', node.name + ':no'] : [node.name];
        for (const label of names) {
          if (labels.has(label)) report('warning', 'AmbiguousTraceName', location + '/name', `Trace-name matching is ambiguous; first used at ${labels.get(label)}. Rename for unambiguous diagrams; execution span IDs remain distinct.`);
          else labels.set(label, location + '/name');
        }
      }
      if (node.role === 'unknown') report('warning', 'OpaqueStep', location, 'This implementation is opaque; do not infer its rules or IO.');
    }
    for (const [position, edge] of flow.edges.entries()) {
      const location = `${path}/flow/edges/${position}`;
      if (!object(edge) || !nodes.has(edge.from) || !nodes.has(edge.to)) {
        report('error', 'UnregisteredNode', location, 'Connect only node IDs declared in this flow.'); continue;
      }
      const source = nodes.get(edge.from).node;
      if ((source.kind === 'branch' && !['yes', 'no'].includes(edge.choice)) || (source.kind !== 'branch' && edge.choice !== undefined)) {
        report('error', 'InvalidBranchChoice', location + '/choice', 'Only branch edges have a yes/no choice.');
      }
    }
    for (const [id, { node, location }] of nodes) if (node.kind === 'branch') {
      for (const choice of ['yes', 'no']) if (!flow.edges.some(edge => object(edge) && edge.from === id && edge.choice === choice && nodes.has(edge.to))) {
        report('error', 'MissingBranch', location, `Declare the ${choice} path of this branch.`);
      }
    }
  }
  return diagnostics;
}
