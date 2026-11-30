import { auditRecord, type AuditIdentity, type AuditChange } from 'koyuki';

/** Application metadata only: authentication and atomic storage belong to the host. */
export function expenseAudit(
  identity: AuditIdentity,
  operation: { readonly name: string },
  change: Omit<AuditChange, 'targetType'>,
) {
  return auditRecord(identity, operation.name, {
    targetType: 'Expense',
    targetId: change.targetId,
    beforeVersion: change.beforeVersion,
    afterVersion: change.afterVersion,
  });
}
