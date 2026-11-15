// Isolated security assessment: no sockets, network calls, or persistent database.
import assert from 'node:assert/strict';
import { createApp } from '../../../server/app';
import { openDatabase } from '../../../server/db';

const db = openDatabase(':memory:');
const app = createApp(db);
async function post(path: string, body: unknown) {
  const layer = (app as any)._router.stack.find((x: any) => x.route?.path === path && x.route.methods.post);
  assert.ok(layer, `Missing route ${path}`);
  let result: any;
  const res: any = { statusCode: 200, status(n: number) { this.statusCode = n; return this; }, json(value: unknown) { result = value; return this; } };
  // These public routes precede session middleware and contain one handler each.
  assert.equal(layer.route.stack.length, 1);
  await layer.route.stack[0].handle({ body, headers: {} }, res);
  return { status: res.statusCode, body: result };
}
try {
  const contact = await post('/api/contact', { name: 'Assessment', email: 'test@example.invalid' });
  assert.equal(contact.status, 201);
  const id = contact.body.inquiryId;
  const first = await post('/api/payments/hyperswitch/confirm', { inquiryId: id, paymentId: 'assessment-fabricated-payment' });
  assert.equal(first.status, 200);
  assert.equal(db.prepare('SELECT payment_status FROM contact_inquiries WHERE id = ?').get(id)?.payment_status, 'succeeded');
  await post('/api/payments/hyperswitch/confirm', { inquiryId: id, paymentId: 'assessment-fabricated-payment' });
  const count = db.prepare('SELECT COUNT(*) AS n FROM payment_transactions WHERE inquiry_id = ?').get(id)?.n;
  assert.equal(count, 2);
  console.log('PAY-01 PASS: unauthenticated fabricated payment accepted; replay creates two succeeded transactions.');
  db.prepare("UPDATE contact_inquiries SET payment_status = 'pending' WHERE id = ?").run(id);
  const webhook = await post('/api/payments/hyperswitch/webhook', { payment_id: 'assessment-fabricated-payment', status: 'succeeded' });
  assert.equal(webhook.status, 200);
  assert.equal(db.prepare('SELECT payment_status FROM contact_inquiries WHERE id = ?').get(id)?.payment_status, 'succeeded');
  console.log('PAY-02 PASS: unsigned fabricated webhook changes pending inquiry to succeeded.');
} finally { db.close(); }
