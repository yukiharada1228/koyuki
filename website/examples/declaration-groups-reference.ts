import { business, defineUseCaseGroup, type GroupExecution } from 'koyuki';
import { submissionDefinition, submissionDecision } from './declaration-rules-reference.js';
import { submissionId, type DeclarationPorts } from './declaration-targets-reference.js';
import type { Change } from './submission-reference-domain.js';
import type { Request } from './submission-reference-ports.js';

export function groupedSubmission(ports: DeclarationPorts) {
  const group = defineUseCaseGroup({
    operation: (_name: 'submit') => submissionId,
    save: (change: Change, execution: GroupExecution<'submit', Request>) => ports.save(change, execution),
  });
  return group.on('submit', { load: (input: Request) => ports.load(input), transition: submissionDefinition });
}

export function submissionBusiness(ports: DeclarationPorts) {
  return business({
    name: 'expenses',
    operation: (_name: 'submit') => submissionId,
    load: (input: Request) => ports.load(input),
    save: (change: Change, execution: GroupExecution<'submit', Request>) => ports.save(change, execution),
    operations: { submit: [submissionDecision] },
  });
}
