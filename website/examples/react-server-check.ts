import { createServerRoot } from 'koyuki/react-server';
import { submitForActor, submission } from './react-server.js';

export async function verifyReactServerExample() {
  const result = await submitForActor('employee-1', 1200);
  if (!result.ok || result.value.actor !== 'employee-1' || result.value.amount !== 1200)
    throw new Error('React example failed');
  const rejected = await submitForActor('employee-1', -1);
  if (rejected.ok || rejected.error !== 'InvalidAmount') throw new Error('Validation was bypassed');
  const parallel = await Promise.all(['employee-a', 'employee-b'].map(actor => submitForActor(actor, 1200)));
  if (!parallel.every((item, index) => item.ok && item.value.actor === ['employee-a', 'employee-b'][index]))
    throw new Error('Concurrent actor roots were mixed');
  if (false) {
    const app = createServerRoot();
    // @ts-expect-error Input is inferred from the shared declaration.
    await app.execute(submission, { amount: '1200' });
    // @ts-expect-error The standalone example also requires a numeric amount.
    await submitForActor('employee-1', '1200');
  }
  return result;
}
