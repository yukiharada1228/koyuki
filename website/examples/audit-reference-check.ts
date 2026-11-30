import { expenseAudit } from './audit-reference.js';

export function verifyAuditReference() {
  const identity = {
    actorId: 'manager-1', operationId: 'request-1', definitionVersion: 'expense.v1',
    occurredAt: '2026-11-30T00:00:00.000Z', token: 'not-audit-data',
  };
  const operation = { name: 'expense.approve.v1' };
  const change = { targetId: 'expense-1', beforeVersion: 1, afterVersion: 2, purpose: 'private expense data' };
  const record = expenseAudit(identity, operation, change);
  if (record.schema !== 'koyuki.audit.v1' || record.operation !== operation.name ||
    record.actorId !== identity.actorId || record.operationId !== identity.operationId ||
    record.targetType !== 'Expense' || record.targetId !== change.targetId ||
    record.beforeVersion !== 1 || record.afterVersion !== 2 || !Object.isFrozen(record))
    throw Error('Audit metadata changed');
  if ('token' in record || 'purpose' in record || identity.token !== 'not-audit-data')
    throw Error('Audit metadata included private payload or changed its input');
  const created = expenseAudit(identity, operation, { targetId: 'expense-2', beforeVersion: null, afterVersion: 1 });
  if (created.beforeVersion !== null || created.afterVersion !== 1) throw Error('Creation audit failed');
  for (const invalid of [
    () => expenseAudit({ ...identity, occurredAt: 'not-a-date' }, operation, change),
    () => expenseAudit(identity, operation, { ...change, afterVersion: 4 }),
    () => expenseAudit(identity, { name: ' expense.approve.v1' }, change),
  ]) {
    let rejected = false;
    try { invalid(); } catch (error) { if (!(error instanceof TypeError)) throw error; rejected = true; }
    if (!rejected) throw Error('Invalid audit metadata was accepted');
  }
}
