import { parseAmount } from './schema-reference.js';
import { describeSubmission } from './flow-reference.js';
import { exploreSubmission } from './model-reference.js';

export async function verifyToolingExample() {
  const accepted = await parseAmount(1200), rejected = await parseAmount(-1);
  if (!accepted.ok || accepted.value !== 1200 || rejected.ok || rejected.error.kind !== 'SchemaValidationFailed')
    throw Error('Schema boundary failed');
  const { graph, mermaid } = describeSubmission();
  if (!graph.nodes.some(node => node.name === 'validate-amount') || !mermaid.startsWith('flowchart TD'))
    throw Error('Declared graph missing');
  const model = exploreSubmission();
  if (model.kind !== 'passed' || model.states !== 2 || model.transitions !== 1)
    throw Error('Finite reference model failed');
  return { accepted, rejected, graph, mermaid, model };
}
