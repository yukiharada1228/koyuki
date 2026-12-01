# Booking study using published Koyuki alpha.10

An independent Node.js 26+ application. `koyuki` is pinned to **0.1.0-alpha.10 from npm**; it does not import the SDK checkout, a tarball or a path alias. This is an AI maintainer's application exercise, not a blind trial or human usability study.

```sh
npm ci
npm run check
npm run check:ts6
npm test
npm run verify
npm start
npm run serve
```

`npm start` performs create → change → cancel against a new local SQLite database, then exits. `npm run serve` exposes a loopback-only API on port 4180 with its own `evidence/demo.sqlite`. All generated databases and validation evidence are retained under `evidence/`; no existing database is accessed. Test/demo authentication uses fixed bearer strings `demo-alice` and `demo-bob`. Production must replace this callback with verified sessions. The console sink deduplicates event IDs only for the current process; durable destination deduplication is a production integration responsibility.

Example request (choose a future startsAt in milliseconds):

```sh
curl http://127.0.0.1:4180/bookings \
 -H 'Authorization: Bearer demo-alice' -H 'Content-Type: application/json' \
 -d '{"operation":"create","id":"booking-1","requestId":"create-1","expectedVersion":0,"title":"Planning","room":"A","startsAt":4102444800000}'
```

Change: same endpoint, `operation:"change"`, a fresh requestId, expectedVersion 1, title/room/startsAt. Cancel: `operation:"cancel"`, a fresh requestId, id and expectedVersion 2. Unknown JSON is parsed before typed dispatch. Actor is supplied by authentication, never by the body. A requestId is scoped by actor and bound to the operation and full typed input. Reusing it with changed input fails. Replay returns the original result even if current policy or booking state has subsequently changed.

## State transitions

| Current | Command | Success | Main rejection |
|---|---|---|---|
| missing | create | booked v1 owned by authenticated actor | invalid schedule / ID already exists |
| booked vN | change | booked vN+1 | forbidden / stale version / invalid schedule |
| booked vN | cancel | cancelled vN+1 | forbidden / stale version / deadline |
| cancelled | change or cancel | none | AlreadyCancelled |

This example does **not** implement room-capacity/overlap scheduling or cross-booking transactions. `room` is a booking detail, not a promise of exclusive occupancy. The previous demo encoded slot details in an ID; this app uses an opaque BookingId with separate details. This is an explicit model choice, not equivalent occupancy coverage.

## Code ownership

- `model.ts`: validated IDs, external inputs, booking state and policy.
- `domain.ts`: independent pure authorization, validation and state transition; Workflow composition.
- `use-case.ts`: explicit load → decision → save, receipt lookup, trace/capture bridge. No independent execution loop.
- `app.tsx`: React Context, shared custom Hook, props and typed operation registrations. Root per authenticated request/session.
- `repository.ts`: SQLite CAS and atomic booking + receipt + outbox commit, plus actor-scoped at-least-once delivery.
- `http.tsx`: authentication/parser boundary and exhaustive typed dispatch.

React/Koyuki/Effect do not supply SQLite transactions or destination exactly-once delivery. The adapter owns these contracts. Notification failures leave a pending outbox and retain the committed business result. Parallel delivery can call a destination more than once; use event.id for deduplication. No automatic retry of writes is added.

`npm run verify` emits and checks declarations with TS7.0.2 and TS6.0.3, copies **only declaration files** into consumers, checks negative ID/operation contracts, and runs compiled tests/demo in development and production. Failed earlier evidence is kept. `capture-boundary.test.ts` intentionally characterizes an alpha.10 limitation; it does not claim that outer capture includes nested rules. `use-case.ts` supplies the application workaround without rerunning the pure workflow.

## Remaining authoring cost

Operation declarations still need explicit input/output types. The three declarations and JSX registrations are distinct, but names are entered once and reused by object reference. A Command union lets one Hook handle all three operations. The HTTP switch narrows that union; it is not string-based operation lookup.

Capture requires a request-local adapter because `withReplay.runDetailed` has no capture argument, and an outer Process capture omits nested rule selections while retaining their trace. The workaround calls Workflow.inspect exactly once inside a detailed decision adapter. No application decision/save is run twice for inspection.

The published SDK README still states that this release is unpublished and describes a local tarball setup. These are documentation issues found in the published package, not evidence that registry installation failed. See the maintainer study report for the alpha.11 shortlist.
