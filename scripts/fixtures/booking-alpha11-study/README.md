# Unpublished alpha.11 booking comparison

This separate fixture uses a locally packed alpha.11 candidate. The alpha.10 fixture and external study remain unchanged. Run `node scripts/test-booking-alpha11-study.mjs` from the SDK checkout. Evidence and databases are retained in the generated consumer.

The public capture overload replaces the request-local selected array and detailed decision/capture adapters. Repository CAS, atomic receipts/outbox and notification deduplication remain application contracts.

## Current integration extension

The current fixture also exercises a business-owned `actorRole` (`member` by default, or `admin`) prop. Admin bypasses only the cancellation deadline for their own booking. Ownership, state and version checks still apply. HTTP authentication now returns `{id, role}` rather than an ID string; role fields in the request body are ignored. See [the policy study](../../../docs/booking-admin-policy.md). The historical alpha.12 first-use study pins its original source commit, so extending this fixture does not rewrite that evidence.

## Cancellation refunds

`npm run demo:refund` composes BookingService with a typed refund operation and a separate SQLite payment simulator. It demonstrates a committed cancellation while payments are offline, followed by receipt replay and one refund. No real money is transferred. See [the refund study](../../../docs/booking-refund.md) for the stable event/operation connection, recovery tests and provider limitations.
