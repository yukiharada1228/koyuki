import { describeFlow, flowMermaid } from 'koyuki';
import { submitExpense } from './playground-domain.js';

// Reading the declaration does not execute its business rules.
export function describeSubmission() {
  return {
    graph: describeFlow(submitExpense),
    mermaid: flowMermaid(submitExpense),
  };
}
