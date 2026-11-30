import { createContext, useContext } from 'react';
import { defineServerOperation } from 'koyuki/react-server';
import { submitExpense, type Actor, type Loaded } from '../expenses/domain.js';
import { ExpenseService } from '../expenses/application.js';
import type { ExpenseRepository, Notification } from '../expenses/ports.js';

export type PreviewInput = Pick<Loaded, 'expense' | 'request'>;
export const previewSubmission = (input: Loaded) => submitExpense.inspect(input);
export const preview = defineServerOperation<PreviewInput, ReturnType<typeof previewSubmission>>('expense.preview.v1');
const ActorContext = createContext<Actor | null>(null);

function useSubmissionPreview(approvalLimit: number) {
  const actor = useContext(ActorContext);
  if (!actor) throw new Error('Submission preview requires an authenticated actor');
  return (input: PreviewInput) => previewSubmission({ ...input, actor, approvalLimit });
}
function SubmissionPreview({ approvalLimit }: { approvalLimit: number }) {
  const execute = useSubmissionPreview(approvalLimit);
  return <preview.Component onExecute={execute} />;
}

export function StudyApplication({ repository, actor, notify, approvalLimit }: {
  repository: ExpenseRepository;
  actor: Actor;
  notify: (event: Notification) => Promise<void>;
  approvalLimit: number;
}) {
  return <ActorContext.Provider value={actor}>
    <ExpenseService repository={repository} actor={actor} notify={notify} approvalLimit={approvalLimit} />
    <SubmissionPreview approvalLimit={approvalLimit} />
  </ActorContext.Provider>;
}
