import { ServerOperation } from 'koyuki/react-server';
import { validateAmount } from './result-reference.js';

/** For integrations whose registration name is only known at runtime. */
export function DynamicAmountService({ name }: { readonly name: string }) {
  return <ServerOperation name={name} onExecute={validateAmount} />;
}
