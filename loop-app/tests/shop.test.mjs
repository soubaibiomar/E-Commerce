// End-to-end API tests against a running shop and its real database.
//   BASE_URL=http://localhost:3000 npm test
// They place and cancel test orders, so never point them at a live shop.
import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import { test } from 'node:test';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
let ip = randomInt(1, 200);
// A new address per call keeps the rate limiter out of tests that are not about it.
const call = (path, { method = 'GET', body, headers = {}, from } = {}) =>
  fetch(BASE + path, {
    method,
    redirect: 'manual',
    headers: { 'x-forwarded-for': from ?? `10.${randomInt(250)}.${randomInt(250)}.${(ip = (ip % 250) + 1)}`, ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body && JSON.stringify(body),
  });
const order = (over = {}) => ({ idempotencyKey: randomUUID(), name: 'Test Client', phone: '06 12 34 56 78', city: 'Casablanca', address: '12 rue du Test', items: [{ id: 28, quantity: 1 }], ...over });
const place = (over) => call('/api/checkout', { method: 'POST', body: order(over) });
const products = async () => new Map((await (await call('/api/products')).json()).products.map((p) => [p.id, p]));
const login = async (who) => {
  const r = await call('/api/staff/session', { method: 'POST', body: { email: `${who}@zeytech.com`, password: `${who[0].toUpperCase()}${who.slice(1)}Password2026!` } });
  assert.equal(r.status, 200);
  const cookie = r.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=strict/i);
  return { cookie: cookie.split(';')[0] };
};
const findId = async (staff, number) => (await (await call('/api/core/orders', { headers: staff })).json()).orders.find((o) => o.orderNumber === number).id;
const move = (staff, id, status) => call(`/api/staff/orders/${id}`, { method: 'PATCH', headers: staff, body: { status } });

test('the product list hides internal fields', async () => {
  const list = await products();
  assert.equal(list.size, 48);
  assert.deepEqual(Object.keys(list.get(19)).sort(), ['brand', 'category', 'id', 'name', 'oldPrice', 'price', 'stock']);
});

test('the server sets the price and ignores one sent by the browser', async () => {
  const price = (await products()).get(28).price;
  const r = await place({ items: [{ id: 28, quantity: 2, unitPrice: 1, price: 1 }], total: 1 });
  assert.equal(r.status, 201);
  assert.equal((await r.json()).total, price * 2);
});

test('bad orders are refused with one message per field', async () => {
  const r = await place({ name: '', phone: '123', items: [{ id: 28, quantity: 1 }] });
  assert.equal(r.status, 422);
  assert.deepEqual(Object.keys((await r.json()).error.fields).sort(), ['name', 'phone']);
  for (const items of [[], [{ id: 28, quantity: 0 }], [{ id: 28, quantity: -3 }], [{ id: 28, quantity: 999 }], [{ id: '28 OR 1=1', quantity: 1 }]]) assert.equal((await place({ items })).status, 422);
  assert.equal((await place({ items: [{ id: 99999, quantity: 1 }] })).status, 409);
});

test('sending the same checkout five times at once creates one order', async () => {
  const body = order();
  const before = (await products()).get(28).stock;
  const all = await Promise.all(Array.from({ length: 5 }, () => call('/api/checkout', { method: 'POST', body }).then((r) => r.json())));
  assert.equal(new Set(all.map((o) => o.orderNumber)).size, 1, JSON.stringify(all));
  assert.equal((await products()).get(28).stock, before - 1);
});

test('twelve buyers cannot buy more than the stock, and cancelling gives it back', async () => {
  const staff = await login('manager');
  const stock = (await products()).get(44).stock;
  assert.ok(stock > 0 && stock < 12);
  const results = await Promise.all(Array.from({ length: 12 }, () => place({ items: [{ id: 44, quantity: 1 }] })));
  const won = await Promise.all(results.filter((r) => r.status === 201).map((r) => r.json()));
  assert.equal(won.length, stock);
  assert.ok(results.every((r) => r.status === 201 || r.status === 409), results.map((r) => r.status).join());
  assert.equal((await products()).get(44).stock, 0);
  for (const o of won) assert.equal((await move(staff, await findId(staff, o.orderNumber), 'cancelled')).status, 200);
  assert.equal((await products()).get(44).stock, stock);
});

test('if one product is sold out, nothing in the bag is reserved', async () => {
  const before = (await products()).get(28).stock;
  assert.equal((await place({ items: [{ id: 28, quantity: 1 }, { id: 36, quantity: 1 }] })).status, 409);
  assert.equal((await products()).get(28).stock, before);
});

test('an order opens only with its number and its phone', async () => {
  const { orderNumber } = await (await place()).json();
  const look = (body) => call('/api/orders/lookup', { method: 'POST', body });
  const ok = await look({ orderNumber, phone: '+212612345678' });
  assert.equal(ok.status, 200);
  const text = await ok.text();
  assert.ok(!text.includes('612345678') && !text.includes('rue du Test') && !text.includes('Test Client'));
  const wrong = await look({ orderNumber, phone: '0699999999' });
  const missing = await look({ orderNumber: 'ZT-AAAAAAAAAA', phone: '0612345678' });
  assert.deepEqual([wrong.status, missing.status], [404, 404]);
  assert.equal(await wrong.text(), await missing.text());
});

test('guessing orders and passwords is slowed down', async () => {
  const many = async (path, body, n) => {
    const from = `172.16.${randomInt(250)}.${randomInt(250)}`;
    let last;
    for (let i = 0; i < n; i++) last = await call(path, { method: 'POST', body, from });
    return last.status;
  };
  assert.equal(await many('/api/orders/lookup', { orderNumber: 'ZT-AAAAAAAAAA', phone: '0612345678' }, 11), 429);
  assert.equal(await many('/api/staff/session', { email: 'admin@zeytech.com', password: 'wrong' }, 6), 429);
});

const STAFF_ONLY = [
  ['GET', '/api/core/users'], ['GET', '/api/core/orders'], ['GET', '/api/core/inventory'], ['POST', '/api/core/inventory'],
  ['GET', '/api/admin/approval'], ['POST', '/api/admin/approval'], ['POST', '/api/admin/remote/command'], ['POST', '/api/ai/copilot'],
  ['POST', '/api/ai/supervisor'], ['POST', '/api/ai/autonomous/daily-report'], ['GET', '/api/analytics/observability'],
  ['POST', '/api/events/process'], ['POST', '/api/events/sale-completed'], ['POST', '/api/n8n/generate-specs'], ['POST', '/api/n8n/chat'],
  ['POST', '/api/chat'], ['GET', '/api/search/hybrid'], ['POST', '/api/search/vision'], ['PATCH', '/api/staff/orders/1'],
];
test('staff addresses are closed to visitors', async () => {
  for (const [method, path] of STAFF_ONLY) {
    const body = method === 'GET' ? undefined : {};
    assert.equal((await call(path, { method, body })).status, 401, `${method} ${path}`);
    assert.equal((await call(path, { method, body, headers: { authorization: 'Bearer made-up' } })).status, 401, `${method} ${path} with a false token`);
  }
  const page = await call('/admin/orders');
  assert.equal(page.status, 307);
  assert.match(page.headers.get('location'), /\/staff\/login$/);
});

test('roles, order steps and sign-out are enforced', async () => {
  const support = await login('support');
  const { orderNumber } = await (await place()).json();
  const id = await findId(support, orderNumber);
  assert.equal((await call('/api/core/users', { headers: support })).status, 403);
  assert.equal((await move(support, id, 'cancelled')).status, 403);
  assert.equal((await move(support, id, 'shipped')).status, 409, 'cannot skip confirmation');
  assert.equal((await move(support, id, 'confirmed')).status, 200);
  const twice = await Promise.all([move(support, id, 'shipped'), move(support, id, 'shipped')]);
  assert.deepEqual(twice.map((r) => r.status).sort(), [200, 409], 'two clicks ship once');
  assert.equal((await call('/api/staff/session', { method: 'DELETE', headers: support })).status, 200);
  assert.equal((await call('/api/core/orders', { headers: support })).status, 401);
});

test('the assistant answers three languages from the catalogue', async () => {
  const ask = async (message) => (await call('/api/assistant', { method: 'POST', body: { message } })).json();
  for (const [q, lang, name] of [
    ['بشحال سماعات سوني؟', 'ar', /WH-1000XM5/], ['Combien coûte le casque Sony ?', 'fr', /WH-1000XM5/], ['How much is the PlayStation 5?', 'en', /PlayStation 5/],
    ['iphone 16 pro max price', 'en', /16 Pro Max/], ['bch7al iphone', 'ar', /iPhone/],
  ]) {
    const a = await ask(q);
    assert.equal(a.lang, lang, q);
    assert.match(a.products[0]?.name ?? '', name, `${q}: ${JSON.stringify(a)}`);
  }
  assert.equal((await ask('where is my order 2?')).kind, 'order');
  assert.equal((await ask('tell me a joke')).kind, 'none');
});

test('pages answer, and unknown ones are real 404s', async () => {
  for (const path of ['/', '/products/19', '/products/30', '/compare?ids=19,20', '/checkout', '/orders', '/staff/login', '/api/health']) assert.equal((await call(path)).status, 200, path);
  for (const path of ['/products/99999', '/products/abc', '/nothing-here']) assert.equal((await call(path)).status, 404, path);
  const r = await call('/');
  assert.equal(r.headers.get('x-powered-by'), null);
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
});

test('the server adds the delivery fee for the city', async () => {
  const price = (await products()).get(28).price;
  for (const [city, fee] of [['Casablanca', 0], ['CASA, Maarif', 0], ['الدار البيضاء', 0], ['Rabat', 45], ['Marrakech', 45]]) {
    const r = await place({ city, address: '12 زنقة الاختبار' });
    assert.equal(r.status, 201, city);
    const body = await r.json();
    assert.deepEqual([body.total, body.deliveryFee], [price + fee, fee], city);
  }
});

test('a changed delivery fee is refused and nothing is reserved', async () => {
  const before = (await products()).get(28).stock;
  for (const [city, deliveryFee, real] of [['Rabat', 0, 45], ['Rabat', 1, 45], ['Casablanca', 45, 0]]) {
    const r = await place({ city, deliveryFee });
    assert.equal(r.status, 409, `${city} ${deliveryFee}`);
    const { error } = await r.json();
    assert.deepEqual([error.code, error.deliveryFee], ['DELIVERY_CHANGED', real]);
  }
  for (const deliveryFee of [-45, '0', null]) assert.equal((await place({ city: 'Rabat', deliveryFee })).status, 422, String(deliveryFee));
  assert.equal((await products()).get(28).stock, before);
  const ok = await place({ city: 'Rabat', deliveryFee: 45 });
  assert.equal(ok.status, 201);
  const { orderNumber, total } = await ok.json();
  const found = await (await call('/api/orders/lookup', { method: 'POST', body: { orderNumber, phone: '0612345678' } })).json();
  assert.deepEqual([found.total, found.deliveryFee], [total, 45]);
});
