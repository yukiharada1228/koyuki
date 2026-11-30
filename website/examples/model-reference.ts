import { exploreModel, type FiniteModel } from 'koyuki/testing';
import { submitExpense } from './playground-domain.js';

// The test author supplies the reference model; it is not inferred.
export const submissionModel: FiniteModel<boolean, 'submit', 'submitted'> = {
  initial: [false],
  key: submitted => String(submitted),
  events: submitted => submitted ? [] : ['submit'],
  step: () => ({ state: true, output: 'submitted' }),
  check: (_before, _event, expected) => {
    const result = submitExpense.run({ kind: 'draft', amount: 1200 });
    return result.ok && result.value.kind === expected.output && expected.state;
  },
  limits: { depth: 1, states: 2, transitions: 1 },
};

export function exploreSubmission() {
  return exploreModel(submissionModel);
}
