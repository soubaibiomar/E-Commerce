// Tests for the service endpoints n8n calls, against a running shop and its real database.
//   npm run test:n8n          (reads the token, the secret and the ports from ../.env)
// They place orders, move stock and change today's usage counters. Never use a live shop.
import assert from 'node:assert/strict';
import { createHmac, randomInt, randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import mariadb from 'mariadb';

const env = process.env;
const BASE = env.BASE_URL ?? `http://localhost:${env.SHOP_PORT ?? 3000}`;
const TOKEN = env.N8N_SERVICE_TOKEN;
assert.ok(TOKEN && env.PAYMENT_WEBHOOK_SECRET, 'N8N_SERVICE_TOKEN and PAYMENT_WEBHOOK_SECRET must be set');
const db = mariadb.createPool({ host: '127.0.0.1', port: Number(env.DB_PORT ?? 3308), user: env.DB_USERNAME, password: env.DB_PASSWORD, database: env.DB_DATABASE, connectionLimit: 3 });
after(() => db.end());

const PHONE = '06 12 34 56 78';
const post = async (path, body, headers = { authorization: `Bearer ${TOKEN}` }) => {
  const r = await fetch(`${BASE}/api/n8n/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const place = async (items = [{ id: 28, quantity: 1 }], phone = PHONE) => {
  const r = await fetch(`${BASE}/api/checkout`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.9.${randomInt(250)}.${randomInt(250)}` },
    body: JSON.stringify({ idempotencyKey: randomUUID(), name: 'Test Client', phone, city: 'Casablanca', address: '12 rue du Test', items }),
  });
  assert.equal(r.status, 201);
  return r.json();
};
const orderRow = async (number) => (await db.query('SELECT * FROM orders WHERE orderNumber = ?', [number]))[0];
const stock = async (id) => (await db.query('SELECT available_qty AS free, reserved_qty AS held, sold_qty AS sold FROM inventory WHERE product_id = ?', [id]))[0];
const sign = (raw, secret = env.PAYMENT_WEBHOOK_SECRET) => createHmac('sha256', secret).update(raw).digest('hex');
const pay = (event, { signature, token = TOKEN } = {}) => {
  const raw = JSON.stringify(event, null, 1); // spaced on purpose: the signature is on the raw bytes
  return post('payment', raw, { authorization: `Bearer ${token}`, 'x-zeytech-signature': signature ?? sign(raw) });
};
const payment = (order, over = {}) => ({ eventId: `pay_${randomUUID()}`, eventType: 'payment.succeeded', orderNumber: order.orderNumber, amount: order.total, currency: 'MAD', ...over });
const exception = (action, orderNumber, phone = PHONE) => post('order-exceptions', { action, orderNumber, phone, traceId: 'tr_test' });

// One valid and one invalid body for each endpoint.
const ENDPOINTS = {
  'rate-limit': [{ senderId: 'endpoint-test', channel: 'WEB' }, { senderId: '' }],
  budget: [{ action: 'record', tokens: 0 }, { action: 'record', tokens: -5 }],
  idempotency: [{ eventId: randomUUID(), eventType: 'TEST' }, { eventType: 'TEST' }],
  'audit-log': [{ traceId: 't', channel: 'WEB', senderId: 's', decision: 'ANSWERED', reply: 'ok' }, { traceId: 't' }],
  catalog: [{ message: 'How much is the PlayStation 5?' }, { message: '' }],
  metrics: [{}, '[1]'],
  errors: [{ traceId: 't', nodeName: 'n', severity: 'ERROR', errorMessage: 'test' }, { traceId: 't', nodeName: 'n', severity: 'LOUD', errorMessage: 'x' }],
  inventory: [{ action: 'check', productId: 28 }, { action: 'reserve', productId: 28, quantity: 999, sessionId: randomUUID() }],
  identity: [null, { orderNumber: 'ZT-AAAAAAAAAA', phone: '123' }],
  'order-exceptions': [null, { action: 'refund_now', orderNumber: 'ZT-AAAAAAAAAA', phone: PHONE, traceId: 't' }],
  payment: [null, '{"eventId":"x"}'],
};

for (const [path, [valid, invalid]] of Object.entries(ENDPOINTS)) {
  test(`${path}: token and input are checked`, async () => {
    for (const headers of [{}, { authorization: 'Bearer wrong' }, { authorization: `Bearer ${TOKEN}x` }, { authorization: 'Bearer ' }, { authorization: TOKEN }]) {
      assert.equal((await post(path, valid ?? invalid, headers)).status, 401);
    }
    const signed = typeof invalid === 'string' ? { 'x-zeytech-signature': sign(invalid) } : {};
    assert.equal((await post(path, invalid, { authorization: `Bearer ${TOKEN}`, ...signed })).status, 422);
    assert.equal((await post(path, 'not json', { authorization: `Bearer ${TOKEN}`, 'x-zeytech-signature': sign('not json') })).status, 422);
    // identity, order-exceptions and payment have their own valid calls below.
    if (valid) assert.equal((await post(path, valid)).status, 200);
  });
}

test('rate limit: the twenty-first message in a minute is refused, and the caller cannot raise the limit', async () => {
  const senderId = randomUUID();
  let last;
  for (let i = 0; i < 20; i++) last = await post('rate-limit', { senderId, channel: 'WEB', maxRequests: 9999 });
  assert.equal(last.body.allowed, true);
  assert.equal((await post('rate-limit', { senderId, channel: 'WEB', maxRequests: 9999 })).body.allowed, false);
});

test('budget: usage is recorded, and both daily limits stop the assistant', async () => {
  const claim = async () => (await post('budget', { action: 'claim' })).body;
  const before = await claim();
  const [saved] = await db.query('SELECT total_calls, total_tokens, total_cost_usd FROM llm_usage_budget WHERE date_key = CURDATE()');
  try {
    assert.equal((await post('budget', { action: 'record', tokens: 1234 })).body.tokensToday, before.tokensToday + 1234);
    await db.query('UPDATE llm_usage_budget SET total_calls = ? WHERE date_key = CURDATE()', [before.maxRequests - 2]);
    const five = await Promise.all([claim(), claim(), claim(), claim(), claim()]);
    assert.equal(five.filter((r) => r.underBudget).length, 2, 'simultaneous requests cannot pass the limit together');
    await db.query('UPDATE llm_usage_budget SET total_calls = 0, total_cost_usd = ? WHERE date_key = CURDATE()', [before.maxUSD]);
    assert.equal((await claim()).underBudget, false, 'the spending limit stops it too');
  } finally {
    await db.query('UPDATE llm_usage_budget SET total_calls = ?, total_tokens = ?, total_cost_usd = ? WHERE date_key = CURDATE()', [saved.total_calls, saved.total_tokens, saved.total_cost_usd]);
  }
});

test('idempotency: one event sent five times at once is new once', async () => {
  const event = { eventId: `evt_${randomUUID()}`, eventType: 'SALE_COMPLETED' };
  const all = await Promise.all(Array.from({ length: 5 }, () => post('idempotency', event)));
  assert.equal(all.filter((r) => r.body.alreadyProcessed === false).length, 1);
  assert.equal((await post('idempotency', event)).body.alreadyProcessed, true);
});

test('audit log and error log store the entry without the phone number', async () => {
  const traceId = `tr_${randomUUID()}`;
  await post('audit-log', { traceId, channel: 'WEB', senderId: 's', decision: 'ANSWERED', reply: 'Call 06 12 34 56 78, price 9200 MAD "quoted"\nline' });
  await post('errors', { traceId, nodeName: 'n', severity: 'CRITICAL', errorMessage: 'failed for +212612345678' });
  const [audit] = await db.query('SELECT * FROM audit_logs WHERE trace_id = ?', [traceId]);
  assert.equal(audit.reply, 'Call [number hidden], price 9200 MAD "quoted"\nline');
  assert.equal(audit.confidence, null);
  const [error] = await db.query('SELECT * FROM platform_error_logs WHERE trace_id = ?', [traceId]);
  assert.equal(error.error_message, 'failed for [number hidden]');
});

test('catalogue: three languages, real prices, and a sold-out product', async () => {
  const [ps5] = await db.query("SELECT productPrice AS price FROM products WHERE id = 35");
  for (const [message, language] of [['بشحال PlayStation 5؟', 'ar'], ['Combien coûte la PlayStation 5 ?', 'fr'], ['How much is the PlayStation 5?', 'en']]) {
    const { body } = await post('catalog', { message });
    assert.equal(body.language, language);
    assert.equal(body.products.find((p) => p.id === 35)?.priceMAD, ps5.price);
    assert.ok(!JSON.stringify(body).includes('cost'), 'cost price stays inside');
  }
  const soldOut = (await post('catalog', { message: 'Is the Nintendo Switch OLED Mario Red available?' })).body.products.find((p) => p.id === 36);
  assert.equal(soldOut.inStock, false);
  // A useless query from the model falls back to what the customer wrote.
  assert.equal((await post('catalog', { query: 'product', message: 'How much is the PlayStation 5?' })).body.kind, 'products');
});

test('metrics: figures match the database', async () => {
  const { body } = await post('metrics', {});
  const [row] = await db.query('SELECT (SELECT COUNT(*) FROM orders) AS orders, (SELECT SUM(available_qty) FROM inventory) AS free');
  assert.equal(body.products, 48);
  assert.ok(Math.abs(Object.values(body.orders).reduce((a, b) => a + b, 0) - Number(row.orders)) <= 3, 'other tests may place orders meanwhile');
  assert.equal(typeof body.stock.available, 'number');
});

test('inventory: two simultaneous reservations cannot take the same last units', async () => {
  const [a, b] = [randomUUID(), randomUUID()];
  const start = await stock(35);
  assert.equal(start.free, 2);
  const both = await Promise.all([a, b].map((sessionId) => post('inventory', { action: 'reserve', productId: 35, quantity: 2, sessionId })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.deepEqual(await stock(35), { free: 0, held: start.held + 2, sold: start.sold });
  const [winner, loser] = both[0].status === 200 ? [a, b] : [b, a];
  // The same session asking again keeps one hold; another session cannot release it.
  assert.equal((await post('inventory', { action: 'reserve', productId: 35, quantity: 2, sessionId: winner })).body.alreadyHeld, true);
  assert.equal((await post('inventory', { action: 'release', productId: 35, sessionId: loser })).body.releasedUnits, 0);
  const released = await Promise.all([1, 2].map(() => post('inventory', { action: 'release', productId: 35, sessionId: winner })));
  assert.equal(released.reduce((n, r) => n + r.body.releasedUnits, 0), 2, 'released once');
  assert.deepEqual(await stock(35), start);
});

test('inventory: a forgotten hold expires, and a sold-out product cannot be held', async () => {
  const start = await stock(1);
  const held = await post('inventory', { action: 'reserve', productId: 1, quantity: 1, sessionId: randomUUID() });
  await db.query('UPDATE inventory_reservations SET expires_at = NOW() - INTERVAL 1 MINUTE WHERE id = ?', [held.body.reservationId]);
  await Promise.all([1, 2, 3].map(() => post('inventory', { action: 'expire' })));
  assert.deepEqual(await stock(1), start);
  assert.equal((await post('inventory', { action: 'reserve', productId: 36, quantity: 1, sessionId: randomUUID() })).status, 409);
  assert.equal((await post('inventory', { action: 'check', productId: 99999 })).status, 404);
});

test('identity: only the right number and phone open an order, and guessing is stopped', async () => {
  const mine = await place();
  const ok = await post('identity', { orderNumber: mine.orderNumber, phone: '+212612345678' });
  assert.equal(ok.body.order.total, mine.total);
  assert.ok(!/otp|code"|612345678|rue du Test/i.test(JSON.stringify(ok.body)));
  const wrong = await post('identity', { orderNumber: mine.orderNumber, phone: '0699999999' });
  const missing = await post('identity', { orderNumber: `ZT-${randomUUID().slice(0, 8)}`, phone: PHONE });
  assert.deepEqual([wrong.status, missing.status], [403, 403]);
  assert.deepEqual(wrong.body, missing.body);
  for (let i = 0; i < 4; i++) await post('identity', { orderNumber: mine.orderNumber, phone: '0699999999' });
  assert.equal((await post('identity', { orderNumber: mine.orderNumber, phone: PHONE })).status, 429);
});

test("order exceptions: another customer's order cannot be read, cancelled or refunded", async () => {
  const theirs = await place(undefined, '0655555555');
  for (const action of ['cancel_order', 'request_refund']) assert.equal((await exception(action, theirs.orderNumber)).status, 403);
  const row = await orderRow(theirs.orderNumber);
  assert.equal(row.status, 'pending');
  assert.equal((await db.query('SELECT id FROM ops_approval_queue WHERE target_id = ?', [row.id])).length, 0);
});

test('order exceptions: the owner cancels once and the stock comes back once', async () => {
  const start = await stock(33);
  const mine = await place([{ id: 33, quantity: 1 }]);
  const twice = await Promise.all([exception('cancel_order', mine.orderNumber), exception('cancel_order', mine.orderNumber)]);
  assert.ok(twice.some((r) => r.body.cancelled));
  assert.equal((await orderRow(mine.orderNumber)).status, 'cancelled');
  assert.deepEqual(await stock(33), start);
  assert.equal((await exception('request_refund', mine.orderNumber)).body.error.code, 'NOT_REFUNDABLE', 'nothing was paid');
});

test('payment: paid once, a refund is only queued for a manager', async () => {
  const mine = await place();
  const event = payment(mine);
  const all = await Promise.all([pay(event), pay(event), pay(event)]);
  assert.deepEqual(all.map((r) => r.status), [200, 200, 200]);
  assert.equal(all.filter((r) => r.body.duplicate === false).length, 1);
  const row = await orderRow(mine.orderNumber);
  assert.deepEqual([row.paymentStatus, row.status], ['PAID', 'pending']);
  assert.equal((await pay(payment(mine))).body.error.code, 'ALREADY_PAID');

  assert.equal((await exception('cancel_order', mine.orderNumber)).body.error.code, 'ALREADY_PAID');
  const refunds = await Promise.all([exception('request_refund', mine.orderNumber), exception('request_refund', mine.orderNumber)]);
  assert.ok(refunds.every((r) => r.body.status === 'PENDING_APPROVAL'));
  const queue = await db.query('SELECT status, amount_mad, approved_by FROM ops_approval_queue WHERE target_id = ?', [row.id]);
  assert.equal(queue.length, 1);
  assert.deepEqual([queue[0].status, Number(queue[0].amount_mad), queue[0].approved_by], ['PENDING_APPROVAL', mine.total, null]);
  assert.equal((await orderRow(mine.orderNumber)).paymentStatus, 'PAID', 'no money moved');
});

test('payment: bad signature, wrong amount, wrong currency and unknown order change nothing', async () => {
  const mine = await place();
  const event = payment(mine);
  const raw = JSON.stringify(event, null, 1);
  for (const signature of ['', 'zz', '0'.repeat(64), sign(raw, 'zeytech_live_webhook_secret_2026'), sign(raw + ' ')]) assert.equal((await pay(event, { signature })).status, 401);
  assert.equal((await pay(event, { token: 'wrong' })).status, 401, 'a good signature does not replace the token');
  for (const over of [{ amount: mine.total - 1 }, { amount: mine.total + 0.01 }, { currency: 'USD' }]) assert.equal((await pay({ ...event, ...over })).body.error.code, 'AMOUNT_MISMATCH');
  assert.equal((await pay(payment({ orderNumber: 'ZT-AAAAAAAAAA', total: 5 }))).status, 404);
  assert.equal((await orderRow(mine.orderNumber)).paymentStatus, 'PENDING');
  assert.equal((await db.query('SELECT id FROM payment_events WHERE provider_event_id = ?', [event.eventId])).length, 0);
  assert.equal((await pay(event)).status, 200, 'the correct event still works afterwards');
});

test('payment: the delivery fee is part of the amount due', async () => {
  const r = await fetch(`${BASE}/api/checkout`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.9.${randomInt(250)}.${randomInt(250)}` },
    body: JSON.stringify({ idempotencyKey: randomUUID(), name: 'Test Client', phone: PHONE, city: 'Rabat', address: '12 rue du Test', items: [{ id: 28, quantity: 1 }] }),
  });
  const mine = await r.json();
  assert.equal(mine.deliveryFee, 45);
  assert.equal((await pay(payment(mine, { amount: mine.total - 45 }))).body.error.code, 'AMOUNT_MISMATCH');
  assert.equal((await pay(payment(mine))).status, 200);
});

test('payment after a cancellation is recorded and a refund is queued', async () => {
  const mine = await place();
  await exception('cancel_order', mine.orderNumber);
  assert.equal((await pay(payment(mine))).body.refundQueued, true);
});
