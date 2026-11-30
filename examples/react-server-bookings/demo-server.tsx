import { createServer, type IncomingMessage } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { build } from 'esbuild';
import { createServerRoot } from 'koyuki/react-server';
import { BookingService, cancellation } from './app.js';
import { BookingRepository } from './repository.js';
import { ReservationService, listBookings, createBooking } from './demo-service.js';
import { parseCancelInput, parseActorId, parseBooking } from './model.js';

/** A local demo identity, not a production authentication adapter. */
export async function startDemo(port = Number(process.env.PORT ?? 4178), database = process.env.BOOKINGS_DB) {
  const authenticatedActor = parseActorId('alice');
  if (!authenticatedActor.ok) throw new Error(authenticatedActor.error);
  const actor = authenticatedActor.value;
  const directory = fileURLToPath(new URL('.data/', import.meta.url));
  mkdirSync(directory, { recursive: true });
  const repository = new BookingRepository(database ?? join(directory, 'demo.sqlite'));
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
  if (!repository.list(actor).length) {
    for (const [room, time, title] of [['青葉', '10:00', 'プロダクトミーティング'], ['白樺', '13:00', 'デザインレビュー'], ['琥珀', '15:00', '次のアイデアを考える']]) {
      const booking = parseBooking({ id: JSON.stringify([room, today, time, title]), owner: actor, kind: 'booked', version: 1 });
      if (!booking.ok) throw new Error(booking.error);
      repository.seed(booking.value);
    }
  }
  const root = createServerRoot();
  await root.renderAsync(<>
    <BookingService repository={repository} actor={actor} notify={async () => {}} />
    <ReservationService store={repository} actor={actor} />
  </>);
  const bundle = await build({ entryPoints: [fileURLToPath(new URL('demo-client.tsx', import.meta.url))], bundle: true, write: false, format: 'esm', platform: 'browser', define: { 'process.env.NODE_ENV': '"production"' }, minify: true });
  const html = readFileSync(new URL('demo.html', import.meta.url));
  const css = readFileSync(new URL('demo.css', import.meta.url));
  async function body(request: IncomingMessage) {
    let text = '';
    request.setEncoding('utf8');
    for await (const chunk of request) { text += chunk; if (Buffer.byteLength(text) > 16384) throw Error('InvalidInput'); }
    return JSON.parse(text) as unknown;
  }
  const active = new Set<Promise<void>>();
  const server = createServer((req, res) => {
    const send = (code: number, value: unknown) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(value)); };
    const work = (async () => {
      if (req.method === 'GET' && req.url === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); return; }
      if (req.method === 'GET' && req.url === '/demo.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(bundle.outputFiles[0]!.contents); return; }
      if (req.method === 'GET' && req.url === '/demo.css') { res.writeHead(200, { 'content-type': 'text/css' }); res.end(css); return; }
      if (req.method === 'GET' && req.url === '/api/bookings') { send(200, await root.execute(listBookings, undefined)); return; }
      if (req.method !== 'POST' || !['/api/bookings', '/api/cancel'].includes(req.url ?? '')) { send(404, { error: 'NotFound' }); return; }
      if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) { send(403, { error: 'Forbidden' }); return; }
      let input: unknown;
      try { input = await body(req); } catch { send(400, { error: 'InvalidInput' }); return; }
      if (req.url === '/api/bookings') {
        const report = await root.execute(createBooking, input);
        send(report.result.ok ? 201 : report.result.error === 'InvalidInput' ? 400 : 409, report); return;
      }
      const parsed = parseCancelInput(input);
      if (!parsed.ok) { send(400, { error: parsed.error }); return; }
      const report = await root.execute(cancellation, parsed.value);
      send(report.result.ok ? 200 : report.result.error === 'Missing' ? 404 : 409, report);
    })().catch(() => { if (!res.headersSent) send(500, { error: 'InternalError' }); else res.end(); });
    active.add(work); void work.finally(() => active.delete(work));
  });
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  return { server, async close() { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); await Promise.all(active); await root.unmountAsync(); repository.close(); } };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const app = await startDemo();
  console.log(`Koyuki booking demo → http://127.0.0.1:${(app.server.address() as { port: number }).port}`);
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void app.close().then(() => process.exit(0)); });
}
