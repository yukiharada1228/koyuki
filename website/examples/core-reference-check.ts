import { double } from './positive-reference.js';
import { workflow, ok, err, combine, fromThrowable } from 'koyuki';
import { validateAmount, describeAmount } from './result-reference.js';
import { parseJson } from './from-throwable-reference.js';
import { readBudget } from './from-promise-reference.js';
import { validateFirst, validateFields, validateLines, validateAndTotal } from './validation-reference.js';
import { submitOnce } from './workflow-branch-reference.js';

export async function verifyCoreReference() {
  const doubled = double.run(2), stopped = double.inspect(0);
  if (!doubled.ok || doubled.value !== 4 || stopped.result.ok || stopped.result.error !== 'Invalid' ||
    stopped.trace.length !== 1 || stopped.trace[0].step !== 'positive') throw Error('Learn Result composition failed');
  if (describeAmount(1200) !== '1200円') throw Error('Result narrowing failed');
  for (const value of [0, -1, 1.5, NaN, Infinity, '1200']) {
    const result = validateAmount(value);
    if (result.ok || result.error !== 'InvalidAmount') throw Error('Amount validation failed');
  }
  const json = parseJson('{"amount":1200}'), malformed = parseJson('{');
  if (!json.ok || typeof json.value !== 'object' || json.value === null ||
    !('amount' in json.value) || json.value.amount !== 1200 || malformed.ok ||
    malformed.error !== 'InvalidJson') throw Error('Synchronous boundary failed');
  const budget = await readBudget(async id => id === 'team-1' ? 10000 : 0)('team-1');
  const rejected = await readBudget(async () => { throw Error('Offline'); })('team-1');
  const thrown = await readBudget(() => { throw Error('Before promise'); })('team-1');
  if (!budget.ok || budget.value !== 10000 || rejected.ok || rejected.error !== 'BudgetUnavailable' ||
    thrown.ok || thrown.error !== 'BudgetUnavailable') throw Error('Asynchronous boundary failed');
  let mapped = false;
  try { fromThrowable(() => { throw Error('External'); }, () => { throw Error('Mapper'); })(); }
  catch (cause) { mapped = cause instanceof Error && cause.message === 'Mapper'; }
  if (!mapped) throw Error('Mapper defect was hidden');

  const first = validateFirst({ amount: 0, purpose: '' });
  const fields = validateFields({ amount: 0, purpose: '' });
  const lines = validateLines([1200, 0, -1]);
  if (first.ok || first.error !== 'InvalidAmount' || fields.ok || fields.error.length !== 2 ||
    fields.error[0]?.field !== 'amount' || fields.error[1]?.field !== 'purpose' ||
    lines.ok || lines.error.map(issue => issue.index).join(',') !== '1,2') throw Error('Validation aggregation failed');
  let evaluated = 0;
  combine([err('First'), (() => { evaluated++; return ok(1); })()]);
  if (evaluated !== 1) throw Error('Already-evaluated Results were treated as lazy');
  const total = validateAndTotal.run([1200, 300]);
  const invalid = validateAndTotal.inspect([0, -1]);
  const overflow = validateAndTotal.run([Number.MAX_SAFE_INTEGER, 1]);
  if (!total.ok || total.value !== 1500 || invalid.result.ok ||
    invalid.trace.some(step => step.step === 'sum') || overflow.ok ||
    overflow.error !== 'TotalOverflow') throw Error('Validation fold failed');

  const draft = { kind: 'draft', amount: 1200 } satisfies Parameters<typeof submitOnce.run>[0];
  const submitted = submitOnce.inspect(draft);
  const repeated = submitOnce.inspect({ kind: 'submitted', amount: 1200 });
  if (!submitted.result.ok || submitted.result.value.kind !== 'submitted' || draft.kind !== 'draft' ||
    submitted.trace.map(step => step.step).join(',') !== 'current-state,submission-state:yes,submit' ||
    repeated.result.ok || repeated.result.error !== 'AlreadySubmitted' ||
    repeated.trace.some(step => step.step === 'submit')) throw Error('Narrowed branch failed');
  if (false) {
    const onlyDraft = workflow('draft', (value: { kind: 'draft' }) => ok(value));
    // @ts-expect-error A draft cannot be passed directly to a submitted-only rule.
    onlyDraft.then('invalid', (value: { kind: 'submitted' }) => ok(value));
  }
}
