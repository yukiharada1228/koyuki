/** @jsx h */
import { type ExecutionScopeOptions, h, createApplicationTemplate, Operation } from '../../framework/authoring.js';
import { ReplayExpenseRepositoryContext, replayedApproval, type ReplayExpenseRepository } from '../react-business/expense-replay.js';

/** Same declaration and repository port, different interpreter. Actor comes from scope. */
export function createEffectExpenseApp(repository: ReplayExpenseRepository, options?: ExecutionScopeOptions) {
  return createApplicationTemplate(
    <ReplayExpenseRepositoryContext.Provider value={repository}>
      <Operation operation={replayedApproval} />
    </ReplayExpenseRepositoryContext.Provider>, { scope: options });
}
