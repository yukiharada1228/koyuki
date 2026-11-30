import { parseActor, parseRequest, type Loaded } from './domain.js';
import { inspectApproval } from './inspect.js';

/** Fixed teaching identities; no authentication, React root or repository is involved. */
export function inspectApprovalExample(role: 'manager' | 'owner') {
  const owner = parseActor({ id: 'employee-1', role: 'employee' });
  const manager = parseActor({ id: 'manager-1', role: 'manager' });
  const request = parseRequest({ id: 'travel-1', requestId: 'approve-1', expectedVersion: 2 });
  if (!owner.ok || !manager.ok || !request.ok) throw Error('Invalid inspection fixture');
  const input: Loaded = {
    expense: { id: request.value.id, owner: owner.value.id, manager: manager.value.id,
      kind: 'submitted', amount: 1200, purpose: 'Customer visit', version: 2 },
    actor: role === 'manager' ? manager.value : owner.value,
    request: request.value, approvalLimit: 10000,
  };
  return { input, evaluation: inspectApproval(input) };
}
