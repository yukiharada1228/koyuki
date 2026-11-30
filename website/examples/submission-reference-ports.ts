import type { Result } from 'koyuki/core';
import type { Loaded, Change, Saved } from './submission-reference-domain.js';

export type Request = { readonly id: string };
export interface SubmissionPorts {
  load(request: Request): Promise<Result<Loaded, 'Missing'>>;
  budget(change: Change): Promise<Result<number, 'BudgetUnavailable'>>;
  save(change: Change): Promise<Result<Saved, 'SaveFailed'>>;
}
