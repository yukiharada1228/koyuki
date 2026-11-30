import { createServerRoot } from 'koyuki/react-server';
import { operation } from './public-api.js';
import { workflow, ok, type Result } from 'koyuki/core';
import { approval, type ExpenseReport } from './expenses/application.js';
import type { StorageError } from './expenses/ports.js';
import type { Request, Actor, ApprovalError } from './expenses/domain.js';
import type { ReplayInputError } from 'koyuki';

export function connect(root: ReturnType<typeof createServerRoot>, input: number) {
  const independent: Result<number, never> = workflow('increment', (n: number) => ok(n + 1)).run(input);
  if (false) {
    // @ts-expect-error typed operation identity retains numeric input in Workers-only types
    root.execute(operation, 'wrong');
    // @ts-expect-error external names cannot enter the typed operation API
    root.execute(operation.name, input);
    // @ts-expect-error explicit external-name dispatch returns unknown
    const unchecked: Promise<number> = root.executeByName(operation.name, input);
    void unchecked;
  }
  return { independent, executed: root.execute(operation, input) };
}
export async function expenseConnection(root: ReturnType<typeof createServerRoot>, input: Request, actor: Actor): Promise<ExpenseReport> {
  if (false) {
    // @ts-expect-error validated ActorId is not an ExpenseId in Workers-only types
    root.execute(approval, { ...input, id: actor.id });
  }
  const report = await root.execute(approval, input);
  if (!report.result.ok) {
    const precise: ApprovalError | StorageError | ReplayInputError = report.result.error;
    void precise;
  }
  return report;
}
