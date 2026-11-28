import * as Effect from 'effect/Effect';
import * as Fiber from 'effect/Fiber';
import * as Scheduler from 'effect/Scheduler';
import * as PubSub from 'effect/PubSub';
import { runSync } from './effect-runtime.js';
/** Bridge the callback presentation API to scoped Effect subscriptions.
 * Delivery failures are diagnostic failures, never business failures.
 */
export function notificationChannel<A>() {
  const pubsub = runSync(PubSub.unbounded<A>());
  // Callback API promises delivery before returning. Use Effect's synchronous
  // dispatcher, and flush it at that boundary; no independent scheduling loop.
  const mixed = new Scheduler.MixedScheduler('sync');
  const dispatcher = mixed.makeDispatcher();
  const scheduler: Scheduler.Scheduler = {
    executionMode: 'sync', shouldYield: fiber => mixed.shouldYield(fiber), makeDispatcher: () => dispatcher,
  };
  const subscriptions = new Map<object, () => void>();
  return {
    get size() { return subscriptions.size; },
    publish(value: A) { PubSub.publishUnsafe(pubsub, value); dispatcher.flush(); },
    subscribe(listener: (value: A) => void, key: object = listener) {
      const previous = subscriptions.get(key); if (previous) return previous;
      const fiber = Effect.runFork(Effect.scoped(Effect.gen(function* () {
        const subscription = yield* PubSub.subscribe(pubsub);
        yield* Effect.forever(Effect.flatMap(PubSub.take(subscription), value => Effect.sync(() => {
          try { void Promise.resolve(listener(value)).catch(() => {}); } catch { /* presentation owns reporting */ }
        })));
      })), { scheduler });
      dispatcher.flush();
      const unsubscribe = () => {
        if (subscriptions.get(key) !== unsubscribe) return;
        subscriptions.delete(key);
        Effect.runFork(Fiber.interrupt(fiber), { scheduler });
        dispatcher.flush();
      };
      subscriptions.set(key, unsubscribe);
      return unsubscribe;
    },
  };
}
