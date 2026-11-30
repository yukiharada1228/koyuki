import { ok, err, defineUseCase, defineUseCaseGroup, business, type RequestExecution, type GroupExecution, type Result, type Execution, type Receipt } from 'koyuki';
import { submissionDecision, submissionDefinition } from './declaration-rules-reference.js';
import { commandSubmission, targetSubmission, requestTargetSubmission, useCaseSubmission, submissionId, type DeclarationPorts } from './declaration-targets-reference.js';
import { groupedSubmission, submissionBusiness } from './declaration-groups-reference.js';
import type { Loaded, Change, Saved } from './submission-reference-domain.js';
import type { Request } from './submission-reference-ports.js';

export async function verifyDeclarationsReference() {
  const pure = submissionDecision.run({ amount: 1200, actor: 'employee-1' });
  if (!pure.ok || pure.value.kind !== 'submitted' || pure.value.actor !== 'employee-1') throw Error('Pure declaration lost context');
  const factories = [
    { create: commandSubmission, requestAware: false },
    { create: targetSubmission, requestAware: false },
    { create: requestTargetSubmission, requestAware: true },
    { create: useCaseSubmission, requestAware: true },
    { create: groupedSubmission, requestAware: true },
    { create: (ports: DeclarationPorts) => submissionBusiness(ports).submit, requestAware: true },
  ];
  for (const { create, requestAware } of factories) for (const scenario of ['success', 'invalid', 'missing', 'save-failure']) {
    let loads = 0, saves = 0;
    const contexts: RequestExecution<Request>[] = [];
    const ports: DeclarationPorts = {
      async load() { loads++; return scenario === 'missing' ? err('Missing') : ok({ amount: scenario === 'invalid' ? -1 : 1200, actor: 'employee-1' }); },
      async save(change, execution) {
        saves++; if (execution) contexts.push(execution);
        return scenario === 'save-failure' ? err('SaveFailed') : ok({ ...change, version: 2 });
      },
    };
    const command = create(ports);
    if (loads || saves) throw Error('Declaration construction started I/O');
    const report = await command.runDetailed({ id: 'expense-1' });
    if (loads !== 1 || saves !== (scenario === 'success' || scenario === 'save-failure' ? 1 : 0)) throw Error('Declaration changed I/O count');
    if (scenario === 'success') {
      if (!report.result.ok || report.result.value.actor !== 'employee-1' || report.result.value.version !== 2) throw Error('Declaration changed saved result');
    } else if (report.result.ok || report.result.error !== (scenario === 'invalid' ? 'InvalidAmount' : scenario === 'missing' ? 'Missing' : 'SaveFailed')) throw Error('Declaration lost a typed error');
    const steps = report.trace.map(stage => stage.step);
    if (scenario === 'missing' ? steps.includes('validate-amount') : !steps.includes('validate-amount')) throw Error('Declaration trace lost validation boundary');
    if (scenario === 'invalid' && steps.includes('evolve')) throw Error('Invalid input reached evolution');
    if (contexts.length !== (requestAware ? saves : 0) || contexts.some(context => context.operation !== submissionId || context.request.id !== 'expense-1')) throw Error('Request context was lost');
  }
}

// Export without return annotations: declaration generation must name only public types.
type ReplaySave = (change: Change, execution: RequestExecution<Request>) => Promise<Result<Execution<Saved>, 'SaveFailed'>>;
type ReplayLookup = (input: Request) => Result<Receipt<Saved>, 'Unavailable'>;
export function replayUseCaseDeclaration(load: DeclarationPorts['load'], save: ReplaySave, lookup: ReplayLookup) {
  return defineUseCase({ operation: submissionId, load: (input: Request) => load(input),
    transition: submissionDefinition, save, replay: { lookup, resolveAfter: error => error === 'SaveFailed' } });
}
export function replayGroupDeclaration(load: DeclarationPorts['load'], save: ReplaySave, lookup: ReplayLookup) {
  return defineUseCaseGroup({ operation: (_name: 'submit') => submissionId,
    save: (change: Change, execution: GroupExecution<'submit', Request>) => save(change, execution),
    replay: { lookup: execution => lookup(execution.request), resolveAfter: error => error === 'SaveFailed' },
  }).on('submit', { load: (input: Request) => load(input), transition: submissionDefinition });
}
export function replayBusinessDeclaration(load: DeclarationPorts['load'], save: ReplaySave, lookup: ReplayLookup) {
  return business({ name: 'expenses', operation: (_name: 'submit') => submissionId,
    load: (input: Request): Promise<Result<Loaded, 'Missing'>> => load(input),
    save: (change: Change, execution: GroupExecution<'submit', Request>) => save(change, execution),
    operations: { submit: [submissionDecision] },
    replay: { lookup: execution => lookup(execution.request), resolveAfter: error => error === 'SaveFailed' },
  });
}
