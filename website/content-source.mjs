import {readFileSync} from 'node:fs';
import {join,basename} from 'node:path';
const examples = {
 'react-server-domain': 'website/examples/react-server-domain.ts',
 'react-server': 'website/examples/react-server.tsx',
 'dynamic-operation-reference': 'website/examples/dynamic-operation-reference.tsx',
 'positive-reference': 'website/examples/positive-reference.ts',
 'playground-domain': 'website/examples/playground-domain.ts',
 'expense-domain': 'examples/react-server-expenses/domain.ts',
 'expense-application': 'examples/react-server-expenses/application.tsx',
 'expense-composition': 'examples/react-server-expenses/composition.tsx',
 'expense-preview-composition': 'scripts/fixtures/react-authoring-study/extension.tsx',
 'expense-policy': 'examples/react-server-expenses/policy.tsx',
 'expense-lesson': 'examples/react-server-expenses/lesson.ts',
 'react-workers-config': 'scripts/fixtures/react-workers/wrangler.jsonc',
 'expense-d1-schema': 'examples/react-server-expenses/d1/schema.sql',
 'expense-inspection': 'examples/react-server-expenses/inspect.ts',
 'result-reference': 'website/examples/result-reference.ts',
 'from-throwable-reference': 'website/examples/from-throwable-reference.ts',
 'from-promise-reference': 'website/examples/from-promise-reference.ts',
 'validation-reference': 'website/examples/validation-reference.ts',
 'workflow-branch-reference': 'website/examples/workflow-branch-reference.ts',
 'submission-reference-domain': 'website/examples/submission-reference-domain.ts',
 'submission-reference-ports': 'website/examples/submission-reference-ports.ts',
 'mutation-reference': 'website/examples/mutation-reference.ts',
 'action-reference': 'website/examples/action-reference.ts',
 'process-reference': 'website/examples/process-reference.ts',
 'collection-effects-reference': 'website/examples/collection-effects-reference.ts',
 'declaration-rules-reference': 'website/examples/declaration-rules-reference.ts',
 'declaration-targets-reference': 'website/examples/declaration-targets-reference.ts',
 'declaration-groups-reference': 'website/examples/declaration-groups-reference.ts',
 'transaction-reference': 'website/examples/transaction-reference.ts',
 'execution-trace-reference': 'website/examples/execution-trace-reference.ts',
 'audit-reference': 'website/examples/audit-reference.ts',
 'retry-reference': 'website/examples/retry-reference.ts',
 'replay-reference': 'website/examples/replay-reference.ts',
 'schema-reference': 'website/examples/schema-reference.ts',
 'flow-reference': 'website/examples/flow-reference.ts',
 'model-reference': 'website/examples/model-reference.ts',
};
export function expandExamples(markdown, root, {showFilenames = false} = {}) {
 return markdown.replace(/<!-- example:([\w-]+) -->/g, (_, name) => {
  const file = examples[name];
  if (!file) throw new Error('Unknown documentation example: ' + name);
  const extension = file.endsWith('.jsonc') ? 'json' : file.endsWith('.sql') ? 'sql' : file.endsWith('.tsx') ? 'tsx' : 'ts';
  return '```' + extension + (showFilenames ? ' filename=' + basename(file) : '') + '\n' + readFileSync(join(root,file),'utf8') + '\n```';
 });
}
