import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { parseCancelInput, parseActorId } from './model.js';
import { startBookingService, cancellation } from './app.js';
import type { BookingServiceRepository, Notification } from './ports.js';

/** Authentication belongs to the host; only verified actors reach a Provider. */
export function createBookingServer(repository: BookingServiceRepository,
  authenticate: (request: IncomingMessage) => Promise<string | null>,
  notify: (event: Notification) => Promise<void>) {
  const active = new Set<Promise<void>>();
  async function handle(request: IncomingMessage, response: ServerResponse) {
    const json = (code: number, body: unknown) => {
      response.writeHead(code, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body));
    };
    if (request.method !== 'POST' || request.url !== '/bookings/cancel') { json(404, { error: 'NotFound' }); return; }
    const actor = parseActorId(await authenticate(request));
    if (!actor.ok) { json(401, { error: 'Unauthenticated' }); return; }
    let raw: unknown;
    try {
      let text = '';
      request.setEncoding('utf8');
      for await (const chunk of request) {
        text += String(chunk);
        if (Buffer.byteLength(text) > 16384) { json(413, { error: 'InputTooLarge' }); return; }
      }
      raw = JSON.parse(text);
    } catch { json(400, { error: 'InvalidJson' }); return; }
    const input = parseCancelInput(raw);
    if (!input.ok) { json(400, input); return; }
    const root = await startBookingService(repository, actor.value, notify);
    try {
      const report = await root.execute(cancellation, input.value);
      const result = report.result;
      const code = result.ok ? 200 : result.error === 'Forbidden' ? 403 : result.error === 'Missing' ? 404 : result.error === 'StorageUnavailable' ? 503 : 409;
      json(code, result);
    } finally { await root.unmountAsync(); }
  }
  const server = createServer((request, response) => {
    const work = handle(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ error: 'InternalError' }));
    });
    active.add(work);
    void work.finally(() => active.delete(work));
  });
  return {
    server,
    /** Stop accepting requests and wait for their operations and roots. */
    async close() {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      await Promise.all([...active]);
    },
  };
}
