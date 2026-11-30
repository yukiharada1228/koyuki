import { defineAction } from 'koyuki';
import { createSubmissionMutation } from './mutation-reference.js';
import type { Request, SubmissionPorts } from './submission-reference-ports.js';

export function createSubmissionAction(ports: SubmissionPorts) {
  return defineAction({
    loadName: 'expense.load',
    load: (request: Request) => ports.load(request),
    mutation: createSubmissionMutation(change => ports.save(change)),
  });
}
