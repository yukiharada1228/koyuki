import { collectEffects, type Result } from 'koyuki';

export function createReceiptDelivery(send: (receipt: string) => Promise<Result<string, 'DeliveryFailed'>>) {
  return collectEffects(send, { concurrency: 2 });
}
