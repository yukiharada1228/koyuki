import {
  defineCommand, defineTarget, defineRequestTarget, defineUseCase,
  type RequestExecution,
} from 'koyuki';
import { submissionDefinition, submissionDecision } from './declaration-rules-reference.js';
import type { Change } from './submission-reference-domain.js';
import type { Request, SubmissionPorts } from './submission-reference-ports.js';

export const submissionId = 'expense.submit.v1';
export interface DeclarationPorts {
  load: SubmissionPorts['load'];
  save(change: Change, execution?: RequestExecution<Request>): ReturnType<SubmissionPorts['save']>;
}

// Bind the adapter before passing it to a generic declaration.
function boundSubmission(ports: DeclarationPorts) {
  return { operation: submissionId, load: ports.load.bind(ports), save: ports.save.bind(ports) };
}

// These are alternatives, not layers to execute one after another.
export function commandSubmission(ports: DeclarationPorts) {
  return defineCommand({ ...boundSubmission(ports), decide: submissionDecision });
}
export function targetSubmission(ports: DeclarationPorts) {
  return defineTarget(boundSubmission(ports)).on(submissionDefinition);
}
export function requestTargetSubmission(ports: DeclarationPorts) {
  return defineRequestTarget(boundSubmission(ports)).on(submissionDefinition);
}
export function useCaseSubmission(ports: DeclarationPorts) {
  return defineUseCase({ ...boundSubmission(ports), transition: submissionDefinition });
}
