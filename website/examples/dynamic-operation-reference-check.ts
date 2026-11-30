import {createElement} from 'react';
import {createServerRoot} from 'koyuki/react-server';
import {DynamicAmountService} from './dynamic-operation-reference.js';

export async function verifyDynamicOperationReference() {
  const dynamicRoot = createServerRoot();
  const name = 'extension.amount.v1';
  try {
    await dynamicRoot.renderAsync(createElement(DynamicAmountService, { name }));
    if (dynamicRoot.listOperations().join(',') !== name) throw Error('Dynamic registration failed');
    for (const input of [1200, -1, '1200', null]) {
      const result = await dynamicRoot.executeByName(name, input);
      if (false) {
        // @ts-expect-error A dynamic name does not infer the handler's output type.
        result.value;
      }
      if (!result || typeof result !== 'object' || !('ok' in result)) throw Error('Invalid dynamic result');
      if (input === 1200 ? result.ok !== true || !('value' in result) || result.value !== 1200
        : result.ok !== false || !('error' in result) || result.error !== 'InvalidAmount') throw Error('Dynamic input validation failed');
    }
  } finally { await dynamicRoot.unmountAsync(); }
}
