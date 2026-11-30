import { defineTransition, step, transition, withInput, ok } from 'koyuki';
import { validateAmount } from './result-reference.js';
import type { Loaded, Change } from './submission-reference-domain.js';

export const submissionDefinition = defineTransition({
  validate: step('validate-amount', withInput((input: Loaded) => validateAmount(input.amount))),
  evolve: ({ input, value }) => ok({
    kind: 'submitted', amount: value, actor: input.actor,
  } satisfies Change),
});

// A pure Workflow: no React root, loading or saving is required to call run.
export const submissionDecision = transition(submissionDefinition);
