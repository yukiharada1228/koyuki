import { defineAction, process, collectEffects, ok, err } from 'koyuki';
import { submit } from './react-server-domain.js';
import { createSubmissionMutation } from './mutation-reference.js';
import { createSubmissionAction } from './action-reference.js';
import { createBudgetedSubmission } from './process-reference.js';
import { createReceiptDelivery } from './collection-effects-reference.js';
import type { Request, SubmissionPorts } from './submission-reference-ports.js';

function fixture(options: { amount?: number; missing?: boolean; budget?: number; budgetMissing?: boolean; saveFailed?: boolean } = {}) {
  const calls = { load: 0, budget: 0, save: 0 };
  const loaded = { amount: options.amount ?? 1200, actor: 'employee-1' };
  const ports: SubmissionPorts = {
    async load() { calls.load++; return options.missing ? err('Missing') : ok(loaded); },
    async budget() { calls.budget++; return options.budgetMissing ? err('BudgetUnavailable') : ok(options.budget ?? 5000); },
    async save(change) { calls.save++; return options.saveFailed ? err('SaveFailed') : ok({ ...change, version: 2 }); },
  };
  return { ports, calls, loaded };
}

export async function verifyExecutionReference() {
  const request = { id: 'expense-1' };
  const mutationFixture = fixture();
  const mutation = createSubmissionMutation(change => mutationFixture.ports.save(change));
  const preview = mutation.prepare(mutationFixture.loaded);
  if (!preview.result.ok || Object.values(mutationFixture.calls).some(count => count !== 0)) throw Error('Prepare performed IO');
  const written = await mutation.runDetailed(mutationFixture.loaded);
  if (!written.result.ok || written.result.value.version !== 2 || mutationFixture.calls.save !== 1 ||
    mutationFixture.calls.load !== 0) throw Error('Mutation did not save once');

  const successful = fixture(), action = createSubmissionAction(successful.ports);
  if (Object.values(successful.calls).some(count => count !== 0)) throw Error('Action construction performed IO');
  const report = await action.runDetailed(request);
  if (!report.result.ok || report.result.value.version !== 2 || successful.calls.load !== 1 || successful.calls.save !== 1 ||
    report.trace.map(step => step.step).join(',') !== 'expense.load,validate-amount,submit,expense.submit.v1') throw Error('Action contract failed');
  for (const options of [{ missing: true }, { amount: -1 }, { saveFailed: true }]) {
    const current = fixture(options), result = await createSubmissionAction(current.ports).run(request);
    const expected = 'missing' in options ? 'Missing' : 'amount' in options ? 'InvalidAmount' : 'SaveFailed';
    if (result.ok || result.error !== expected || current.calls.save !== ('saveFailed' in options ? 1 : 0)) throw Error('Action failure did not stop');
  }
  const defect = Error('Load defect');
  let rejected = false;
  try { await createSubmissionAction({ ...successful.ports, load: async () => { throw defect; } }).run(request); }
  catch (cause) { rejected = cause === defect; }
  if (!rejected) throw Error('Unexpected exception became a business Result');

  const budgeted = fixture(), program = createBudgetedSubmission(budgeted.ports);
  const detailed = await program.runDetailed(request, {
    input: (_value, step) => step,
    result: result => result.ok ? 'accepted' : 'rejected',
  });
  if (!detailed.result.ok || detailed.result.value.version !== 2 || budgeted.calls.load !== 1 || budgeted.calls.budget !== 1 ||
    budgeted.calls.save !== 1 || detailed.trace.map(step => step.step).join(',') !==
    'expense.load,validate-amount,submit,budget.load,check-budget,expense.submit-budgeted.v1' ||
    detailed.observations.map(item => item.step).join(',') !== 'expense.load,validate-amount,submit,budget.load,commit') throw Error('Process execution or observation failed');
  for (const options of [{ missing: true }, { amount: -1 }, { budgetMissing: true }, { budget: 500 }, { saveFailed: true }]) {
    const current = fixture(options), result = await createBudgetedSubmission(current.ports).run(request);
    const expected = 'missing' in options ? 'Missing' : 'amount' in options ? 'InvalidAmount' :
      'budgetMissing' in options ? 'BudgetUnavailable' : 'budget' in options ? 'BudgetExceeded' : 'SaveFailed';
    if (result.ok || result.error !== expected || current.calls.save !== ('saveFailed' in options ? 1 : 0) ||
      ('missing' in options || 'amount' in options) && current.calls.budget !== 0) throw Error('Process failure did not stop');
  }
  const observed = fixture();
  const captureFailed = await createBudgetedSubmission(observed.ports).runDetailed(request, {
    input: () => { throw Error('Capture failed'); }, result: result => result.ok,
  });
  if (!captureFailed.result.ok || observed.calls.save !== 1 || !captureFailed.observationErrors.length)
    throw Error('Observation failure changed the saved business result');

  let active = 0, maximum = 0;
  const delivery = createReceiptDelivery(async receipt => {
    active++; maximum = Math.max(maximum, active); await Promise.resolve(); active--;
    return receipt === 'bad' ? err('DeliveryFailed') : ok(receipt + '-sent');
  });
  const sent = await delivery(['a', 'b', 'c']), failures = await delivery(['a', 'bad', 'c']);
  if (!sent.ok || sent.value.join(',') !== 'a-sent,b-sent,c-sent' || maximum > 2 || failures.ok ||
    failures.error.length !== 1 || failures.error[0]?.index !== 1 || failures.error[0]?.error !== 'DeliveryFailed') throw Error('Bounded collection failed');
  let invalid = false;
  try { collectEffects(async () => ok(1), { concurrency: 0 }); }
  catch (cause) { invalid = cause instanceof RangeError; }
  if (!invalid) throw Error('Invalid concurrency was accepted');
  if (false) {
    // @ts-expect-error The loaded string cannot enter a submission mutation.
    defineAction({ loadName: 'wrong', load: async (_request: Request) => ok('wrong'), mutation });
    // @ts-expect-error A request key is not the complete domain input.
    process<Request>().through(submit);
    // @ts-expect-error Fields already present in the context cannot be replaced.
    process<{ amount: number }>().effect('wrong', async () => ok(1), 'amount');
  }
}
