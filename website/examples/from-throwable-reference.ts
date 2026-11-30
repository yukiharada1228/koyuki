import { fromThrowable } from 'koyuki/core';

// JSON parsing is an explicit boundary. Its value still needs domain validation.
export const parseJson = fromThrowable(
  (text: string): unknown => JSON.parse(text),
  (): 'InvalidJson' => 'InvalidJson',
);
