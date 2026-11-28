import * as v from 'valibot';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { ExpenseSchema } from '../domain.js';
const Payload = v.variant('kind', [
  v.strictObject(ExpenseSchema.options[0].entries),
  v.strictObject(ExpenseSchema.options[1].entries),
  v.strictObject(ExpenseSchema.options[2].entries),
  v.strictObject(ExpenseSchema.options[3].entries),
]);
const Event = v.strictObject({ id: v.pipe(v.string(), v.minLength(1), v.maxLength(200)), type: v.literal('expense.changed.v1'), payload: Payload });
const Receipt = v.object({ content: v.string() });
const api = new Hono<{ Bindings: NotificationEnv }>();
api.use('/events', bodyLimit({ maxSize: 16384 }));
api.post('/events', async c => {
    const request = c.req.raw, env = c.env;
    // A private service-binding receiver, not a public authenticated endpoint.
    const text = await request.text();
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { return new Response(null, { status: 400 }); }
    const parsed = v.safeParse(Event, raw);
    if (!parsed.success || parsed.output.id !== request.headers.get('Idempotency-Key')) return new Response(null, { status: 400 });
    const event = parsed.output;
    // ExpenseSchema reconstructs fields in schema order. Key order in incoming
    // JSON does not cause a false mismatch; meaningful changed content does.
    const content = JSON.stringify(event);
    try {
      await env.INBOX.prepare('INSERT INTO inbox(id,content) VALUES(?,?)').bind(event.id, content).run();
      return Response.json({ kind: 'accepted' }, { status: 201 });
    } catch (cause) {
      const raw: unknown = await env.INBOX.prepare('SELECT content FROM inbox WHERE id=?').bind(event.id).first();
      if (raw === null) { console.error('Notification receipt unavailable', cause); return new Response(null, { status: 503 }); }
      const receipt = v.safeParse(Receipt, raw);
      if (!receipt.success) return new Response(null, { status: 500 });
      return receipt.output.content === content ? Response.json({ kind: 'replayed' }) : Response.json({ error: 'IdempotencyConflict' }, { status: 409 });
    }
});
export default { fetch: api.fetch } satisfies ExportedHandler<NotificationEnv>;
