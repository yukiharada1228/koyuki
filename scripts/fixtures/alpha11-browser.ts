import { process, workflow, withReplay, ok, type Receipt, type Result, type WorkflowCapture } from 'koyuki';

const failures: string[] = [];
window.addEventListener('error', event => failures.push(`error: ${event.message}`));
window.addEventListener('unhandledrejection', event => failures.push(`unhandled: ${String(event.reason)}`));
const originalError = console.error.bind(console);
console.error = (...values: unknown[]) => { failures.push(`console.error: ${values.map(String).join(' ')}`); originalError(...values); };
function check(condition: unknown, message: string): asserts condition { if (!condition) throw Error(message); }

async function validate() {
  failures.length = 0;
  const cases: { name: string; passed: boolean }[] = [];
  let saves = 0, decisions = 0, receipt: number | undefined;
  const inner = workflow('inner-rule', (n: number) => { decisions++; return ok(n + 1); });
  const command = process<number>().effect('decision', process<number>().through(inner))
    .effect('save', async n => { saves++; receipt = n; return ok({ kind: 'committed' as const, value: n }); });
  const replay = withReplay(command, {
    lookup: (): Result<Receipt<number>, never> => ok(receipt === undefined ? { kind: 'missing' } : { kind: 'found', value: receipt }),
    resolveAfter: () => false,
  });
  const capture: WorkflowCapture<string, string> = { includeNested: true, input: (_value, step) => step, result: result => result.ok ? 'ok' : 'error' };
  const first = await replay.runDetailed(1, capture);
  check(first.attempt?.trace?.some(t => t.step === 'inner-rule'), 'missing inner trace');
  check(first.observations.filter(o => o.step === 'inner-rule').length === 1, 'duplicate or missing inner selection');
  check(saves === 1 && decisions === 1, 'initial execution repeated');
  cases.push({ name: 'Inner trace/capture; one decision and one save', passed: true });
  const cached = await replay.runDetailed(1, capture);
  check(cached.attempt === null && saves === 1 && decisions === 1, 'cached replay executed command');
  check(cached.observations.every(o => o.step === 'replay.snapshot' || o.step === 'replay.lookup:before'), 'invented replay observation');
  cases.push({ name: 'Cached replay only observes snapshot and lookup', passed: true });
  const initialExecution = { saves, decisions };

  type Request = { actor: string; value: number };
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  const writes: Request[] = [];
  const concurrent = withReplay(process<Request>()
    .effect('load', async request => { if (request.actor === 'alice') await gate; return ok(request); })
    .effect('decide', process<Request>().through(workflow('actor-rule', (request: Request) => ok(request))))
    .effect('save', async request => { writes.push(request); return ok({ kind: 'committed' as const, value: request }); }),
  { lookup: () => ok({ kind: 'missing' as const }), resolveAfter: () => false });
  const select: WorkflowCapture<string, string> = {
    includeNested: true,
    input: value => value !== null && typeof value === 'object' && 'actor' in value && 'value' in value ? `${String(value.actor)}:${String(value.value)}` : 'other',
    result: result => result.ok ? 'ok' : 'error',
  };
  const alice = concurrent.runDetailed({ actor: 'alice', value: 1 }, select);
  const bob = await concurrent.runDetailed({ actor: 'bob', value: 2 }, select);
  release();
  const aliceReport = await alice;
  check(bob.observations.find(o => o.step === 'actor-rule')?.input === 'bob:2', 'bob input leaked');
  check(aliceReport.observations.find(o => o.step === 'actor-rule')?.input === 'alice:1', 'alice input leaked');
  check(writes.map(w => w.actor).join() === 'bob,alice', 'concurrent writes mixed');
  cases.push({ name: 'Concurrent actors and selected values stay isolated', passed: true });

  let capturedSaves = 0;
  const countCapturedSaves = () => capturedSaves;
  const captureCommand = withReplay(process<number>().effect('decision', process<number>().through(inner))
    .effect('save', async n => { capturedSaves++; return ok({ kind: 'committed' as const, value: n }); }),
  { lookup: () => ok({ kind: 'missing' as const }), resolveAfter: () => false });
  for (const input of [() => { throw Error('selector'); }, () => Promise.reject(Error('async selector'))]) {
    const report = await captureCommand.runDetailed(1, { includeNested: true, input, result: () => null });
    check(report.result.ok && report.observationErrors.some(e => e.step === 'inner-rule'), 'input capture changed business result');
  }
  const badResult = await captureCommand.runDetailed(1, { includeNested: true, input: () => null, result: () => Promise.reject(Error('async result')) });
  check(badResult.result.ok && badResult.observationErrors.some(e => e.phase === 'result'), 'result capture changed business result');
  check(countCapturedSaves() === 3, 'capture failures changed saves');
  cases.push({ name: 'Throwing and async selectors preserve committed results', passed: true });
  const brokenOption: WorkflowCapture<null, null> = {
    get includeNested(): true { throw Error('option getter'); }, input: () => null, result: () => null,
  };
  const optionReport = await captureCommand.runDetailed(1, brokenOption);
  check(optionReport.result.ok && countCapturedSaves() === 4, 'option getter changed business result');
  check(optionReport.observationErrors.some(e => e.step === 'capture.configuration'), 'option failure missing');
  cases.push({ name: 'Throwing capture option getter is isolated', passed: true });
  await new Promise(resolve => setTimeout(resolve, 50));
  check(failures.length === 0, failures.join('\n'));
  cases.push({ name: 'No console errors, page errors or unhandled rejections', passed: true });
  return { passed: true, cases, initialExecution, ruleEvaluationsAcrossAllCases: decisions, capturedSaves, first, cached, errors: [...failures], userAgent: navigator.userAgent };
}

const button = document.querySelector('button');
const output = document.querySelector('pre');
if (!button || !output) throw Error('Missing test UI');
button.addEventListener('click', async () => {
  button.disabled = true;
  document.body.dataset.status = 'running';
  try {
    const report = await validate(); output.textContent = JSON.stringify(report, null, 2); document.body.dataset.status = 'passed';
  } catch (error) {
    output.textContent = JSON.stringify({ passed: false, error: String(error), errors: failures }, null, 2); document.body.dataset.status = 'failed';
  } finally { button.disabled = false; }
});
