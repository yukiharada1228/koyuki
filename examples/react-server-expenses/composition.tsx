/** @jsxRuntime automatic */
/** @jsxImportSource react */
import type { ComponentProps } from 'react';
import { defineServerOperation } from 'koyuki/react-server';
import { ExpenseService } from './application.js';

export const health = defineServerOperation<void, 'ready'>('application.health.v1');

/** Compose ordinary React components in the application's own root. */
export function ExpenseApplication(props: ComponentProps<typeof ExpenseService>) {
  return <>
    <ExpenseService {...props} />
    <health.Component onExecute={() => 'ready'} />
  </>;
}
