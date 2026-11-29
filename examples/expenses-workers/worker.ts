import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { verify } from 'hono/jwt';
import { bodyLimit } from 'hono/body-limit';
import * as v from 'valibot';
import { ActorId, ActorSchema, RequestSchema, ApprovalPolicySchema, type Actor } from './domain.js';
import { createExpenseApp, submission, approval, financeApproval, sendBack } from './application.js';
import { D1Expenses } from './repository.js';
import { deliverOutbox } from './outbox.js';
import { LegacyOperation } from './legacy.js';
import { recoverLegacyReceipt } from './legacy-recovery.js';
const Claims = v.object({ sub: ActorId, exp: v.number() });
const api = new Hono<{ Bindings: Env; Variables: { actor: Actor } }>();
api.use('/expenses/*', bodyLimit({ maxSize: 4096 }));
api.use('/expenses/*', async (c, next) => {
  const token = c.req.header('Authorization');
  if (!token?.startsWith('Bearer ')) return c.json({ error: 'Unauthenticated' }, 401);
  let claims;
  try {
    const raw: unknown = await verify(token.slice(7), c.env.AUTH_SECRET, { alg: 'HS256', iss: c.env.JWT_ISSUER, aud: c.env.JWT_AUDIENCE });
    claims = v.safeParse(Claims, raw);
  } catch { return c.json({ error: 'Unauthenticated' }, 401); }
  if (!claims.success) return c.json({ error: 'Unauthenticated' }, 401);
  c.set('actor', v.parse(ActorSchema, { id: claims.output.sub }));
  await next();
});
// Explicitly versioned recovery route. Never invokes an Operation or drains an outbox.
api.post('/expenses/:id/legacy-receipts/:action', async c => {
  const operation = v.safeParse(LegacyOperation, `expense.${c.req.param('action')}.v1`);
  if (!operation.success) return c.json({ error: 'NotFound' }, 404);
  let raw: unknown;
  try { raw = await c.req.json(); } catch { return c.json({ error: 'InvalidInput' }, 400); }
  const Body = v.strictObject({ requestId: RequestSchema.entries.requestId, expectedVersion: RequestSchema.entries.expectedVersion, reason: RequestSchema.entries.reason });
  const body = v.safeParse(Body, raw);
  if (!body.success) return c.json({ error: 'InvalidInput' }, 400);
  const input = v.safeParse(RequestSchema, { ...body.output, id: c.req.param('id') });
  if (!input.success) return c.json({ error: 'InvalidInput' }, 400);
  const result = await recoverLegacyReceipt(c.env.DB, operation.output, input.output, c.get('actor'));
  if (!result.ok) return c.json({ error: result.error }, result.error === 'Forbidden' ? 403 : result.error === 'IdempotencyConflict' ? 409 : result.error === 'StorageUnavailable' ? 503 : 500);
  return result.value.kind === 'missing' ? c.json({ error: 'Missing' }, 404) : c.json({ kind: 'replayed', value: result.value.value }, 200);
});
const policy = v.parse(ApprovalPolicySchema, { kind: 'manager-and-finance', threshold: 100000, financeApprover: 'finance' });
const operations = { submit: submission, approve: approval, 'finance-approve': financeApproval, return: sendBack };
api.post('/expenses/:id/:action', async c => {
  const action = c.req.param('action');
  const operation = action === 'submit' ? operations.submit : action === 'approve' ? operations.approve : action === 'finance-approve' ? operations['finance-approve'] : action === 'return' ? operations.return : null;
  if (!operation) return c.json({ error: 'NotFound' }, 404);
  let raw: unknown;
  try { raw = await c.req.json(); } catch { return c.json({ error: 'InvalidInput' }, 400); }
  // The route owns the ID; body IDs/actors and other extra fields are rejected.
  const Body = v.strictObject({ requestId: RequestSchema.entries.requestId, expectedVersion: RequestSchema.entries.expectedVersion, reason: RequestSchema.entries.reason });
  const body = v.safeParse(Body, raw);
  if (!body.success) return c.json({ error: 'InvalidInput' }, 400);
  const input = v.safeParse(RequestSchema, { ...body.output, id: c.req.param('id') });
  if (!input.success) return c.json({ error: 'InvalidInput' }, 400);
  const app = createExpenseApp(new D1Expenses(c.env.DB), c.get('actor'), policy);
  const report = await app.executeDetailed(operation, input.output);
  if (!report.result.ok) {
    const error = report.result.error;
    const status = error === 'Forbidden' ? 403 : error === 'Missing' ? 404 : error === 'Conflict' || error === 'IdempotencyConflict' || error === 'InvalidState' ? 409 : error === 'StorageUnavailable' ? 503 : error === 'CorruptStorage' ? 500 : 422;
    return c.json({ error }, status);
  }
  // Durable outbox is already committed. A failed notification never rewrites
  // the business outcome. The scheduled handler retries pending messages.
  const delivery = await deliverOutbox(c.env.DB, c.env.NOTIFICATIONS);
  return c.json({ ...report.result.value, notification: delivery }, 200);
});
api.onError((error, c) => {
  if (error instanceof HTTPException) return error.getResponse();
  console.error('Expense API defect', error); return c.json({ error: 'InternalError' }, 500);
});
export default {
  fetch: api.fetch,
  async scheduled(_controller, env) { await deliverOutbox(env.DB, env.NOTIFICATIONS); },
} satisfies ExportedHandler<Env>;
