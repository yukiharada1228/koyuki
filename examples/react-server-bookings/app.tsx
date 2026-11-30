import { createContext, useContext, useMemo, useState, useEffect } from 'react';
import { createServerRoot, defineServerOperation } from 'koyuki/react-server';
import type { CancelInput, ActorId } from './model.js';
import type { BookingServiceRepository, Notification } from './ports.js';
import { createCancellation } from './cancellation.js';

const Repository = createContext<BookingServiceRepository | null>(null);
const Actor = createContext<ActorId | null>(null);
const Notify = createContext<((event: Notification) => Promise<void>) | null>(null);

export type CancellationReport = Awaited<ReturnType<ReturnType<typeof createCancellation>['runDetailed']>> & {
  readonly deliveryFailures: readonly unknown[];
};
export const cancellation = defineServerOperation<CancelInput, Promise<CancellationReport>>('booking.cancel.v1');
export const status = defineServerOperation<void, { pending: number; completed: number; changes: number }>('booking.status');

function BookingOperations() {
  const repository = useContext(Repository), actor = useContext(Actor), notify = useContext(Notify);
  if (!repository || !actor || !notify) throw new Error('BookingService requires repository, authenticated actor and notification handler');
  const command = useMemo(() => createCancellation(repository, actor), [repository, actor]);
  const [pending, setPending] = useState(0), [completed, setCompleted] = useState(0), [changes, setChanges] = useState(0);
  useEffect(() => repository.subscribe(() => setChanges(n => n + 1)), [repository]);
  const cancel = async (input: CancelInput): Promise<CancellationReport> => {
    setPending(n => n + 1);
    try {
      const report = await command.runDetailed(input);
      const deliveryFailures = report.result.ok ? await repository.deliver(notify) : [];
      if (report.result.ok && report.result.value.kind === 'committed') setCompleted(n => n + 1);
      return { ...report, deliveryFailures };
    } finally { setPending(n => n - 1); }
  };
  return <>
    <cancellation.Component onExecute={cancel} />
    <status.Component onExecute={() => ({ pending, completed, changes })} />
  </>;
}

/** Dependencies belong to this service; callers compose it in their own React root. */
export function BookingService({ repository, actor, notify }: {
  repository: BookingServiceRepository;
  actor: ActorId;
  notify: (event: Notification) => Promise<void>;
}) {
  return <Repository.Provider value={repository}><Actor.Provider value={actor}><Notify.Provider value={notify}>
    <BookingOperations />
  </Notify.Provider></Actor.Provider></Repository.Provider>;
}

/** One independently owned root per authenticated session/request; repository may be shared. */
export async function startBookingService(repository: BookingServiceRepository, actor: ActorId, notify: (event: Notification) => Promise<void>) {
  const root = createServerRoot();
  try {
    await root.renderAsync(<BookingService repository={repository} actor={actor} notify={notify} />);
    return root;
  } catch (error) {
    await root.unmountAsync();
    throw error;
  }
}
