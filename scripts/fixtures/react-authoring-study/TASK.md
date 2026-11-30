# React authoring exercise

This is a reproducible task specification, not evidence that an independent participant has completed it. The current `extension.tsx` is the maintainer's reference answer. Do not show it during a first-use trial. `verify.tsx` is the acceptance oracle; do not change it to accommodate a candidate answer.

## Allowed material

Give the participant the current Learn, Reference, `examples/react-server-expenses/` and this task. Record the exact git commit and working-tree patch. Old alpha examples and private package source are not allowed as authoring instructions. An assessor can inspect private implementation separately but must record that intervention.

## Tasks

Implement `study/extension.tsx` in an isolated consumer containing the existing `expenses/` example at its root. Use public package imports only. The relative imports from your answer into the provided expense example start with `../expenses/`.

```text
consumer/
  expenses/             provided expense example
  study/extension.tsx   participant answer
```

The repository's reference answer lives at `scripts/fixtures/react-authoring-study/extension.tsx`; the package consumer copies it into the layout above. A first-use participant must not read that reference answer.

1. Export `previewSubmission(input: Loaded)`, a plain TypeScript function which returns the existing submission workflow's detailed evaluation. It must not read or save data, create receipts, notify, or require a React root. Preserve its precise success/error types.
2. Export the typed operation identity `preview`, named `expense.preview.v1`. Its input has `expense` and `request`; it receives the authenticated actor from an ordinary React Context through a custom Hook. Register the same identity through JSX. It returns the actual evaluation, including internal trace, without saving.
3. Export `StudyApplication` with required `repository`, `actor`, `notify`, and numeric `approvalLimit` props. Compose the existing `ExpenseService` and the preview in an application-owned root. Do not fork the existing expense rules, storage adapter or execution boundary.
4. Support two roots for different actors against one repository. Rendering must perform no business I/O. Concurrent preview must succeed for the owner and return `Forbidden` for another actor, without crossing scopes.
5. An expense of 3000 can be submitted; approval with limit 2000 fails without saving. Re-render the manager root with limit 5000, then approve with a fresh request ID. Repeating that successful request must replay its receipt without another save. Do not change the actor on a shared root for concurrent requests.

The preview uses the existing submission rule; it is not a reservation, transaction, or authorization guarantee for a later save. The submission rule does not use the approval limit, so its preview may supply the existing default of 10000. The actual approval limit belongs to `ExpenseService` props.

## Acceptance and recording

Place the answer at `scripts/fixtures/react-authoring-study/extension.tsx`, then run `npm run test:docs:examples`. The verifier is copied alongside the answer and expense example into an isolated consumer. It installs a packed Koyuki, uses public imports, emits declarations, consumes those declarations, and runs development/production checks under TypeScript 6 and 7. SDK source aliases and `skipLibCheck` are not used.

Record separately:

- Context/Hook/props knowledge the participant already had; whether they saw the answer or package internals.
- Time to the first correctly typed operation and first successful execution; capture the actual clock values, not an estimate.
- Compiler diagnostics, failed acceptance checks and every hint, in their original order.
- Added type annotations, assertions, generic arguments, manual Result propagation and handwritten load/save/replay connections, with file locations.
- Whether an operation name was repeated for dispatch, whether actor scope was mutated per request, and whether source business rules were copied.
- Participant suggestions and assessor implementation changes, separately.

Passing the oracle demonstrates these contracts only. Do not convert it into a human usability result, an independent AI study, a general cancellation guarantee, or a database durability test. Replacing the oracle, widening types or adding unchecked assertions invalidates the trial.
