import { ok, err, type Result } from '../../packages/koyuki/src/index.js';
import type { PersistedTag, QuotaError } from './domain.js';
declare const proof: unique symbol;
interface LifecycleContext {
  readonly current: PersistedTag;
  readonly activeCount: number; readonly max: number;
}
export type LoadedActiveTag = Readonly<LifecycleContext & { kind: 'active' }>;
export type LoadedArchivedTag = Readonly<LifecycleContext & { kind: 'archived' }>;
export type LifecycleCommand = LoadedActiveTag | LoadedArchivedTag;
export type ActiveTag = LoadedActiveTag & { readonly [proof]: 'active' };
export type ArchivedTag = LoadedArchivedTag & { readonly [proof]: 'archived' };
export type RestorableTag = LoadedArchivedTag & { readonly [proof]: 'restorable' };
export function requireActive(command: LifecycleCommand): Result<ActiveTag, { kind: 'AlreadyArchived' }> {
  return command.kind === 'archived' ? err({ kind: 'AlreadyArchived' }) : ok(Object.freeze({ ...command }) as ActiveTag);
}
export function requireArchived(command: LifecycleCommand): Result<ArchivedTag, { kind: 'NotArchived' }> {
  return command.kind === 'archived' ? ok(Object.freeze({ ...command }) as ArchivedTag) : err({ kind: 'NotArchived' });
}
export function checkRestoreCapacity(command: ArchivedTag): Result<RestorableTag, QuotaError> {
  return command.activeCount >= command.max ? err({ kind: 'TagLimitReached', max: command.max })
    : ok(Object.freeze({ kind: command.kind, current: command.current, activeCount: command.activeCount, max: command.max }) as RestorableTag);
}
