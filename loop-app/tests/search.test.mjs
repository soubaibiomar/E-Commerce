// Search and delivery rules, without a server: npm run test:unit
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrival, zoneById, zoneForCity } from '../lib/shop/delivery.ts';
import { search } from '../lib/shop/search.ts';
import { groupSpecs, keySpecs, sizeOf } from '../lib/shop/sheet.ts';

const LABELS = { 1: 'Laptops', 2: 'Phones & tablets', 3: 'Audio', 4: 'Wearables & home', 5: 'Gaming', 6: 'Accessories' };
const P = [
  [1, 1, 'Apple MacBook Pro 16" M3 Max', 'Apple'], [3, 1, 'Dell XPS 15 9530 OLED Touch', 'Dell'], [10, 2, 'Apple iPhone 16 Pro Max 512GB Desert Titanium', 'Apple'],
  [12, 2, 'Samsung Galaxy S25 Ultra 512GB Titanium Gray', 'Samsung'], [17, 2, 'Apple iPad Pro 13" M4 Ultra-Thin OLED (512GB)', 'Apple'], [19, 3, 'Sony WH-1000XM5 Wireless Noise Canceling', 'Sony'],
  [24, 3, 'Sony WF-1000XM5 True Wireless Earbuds', 'Sony'], [28, 6, 'Ugreen Nexode 100W 4-Port GaN Desktop Fast Charger', 'Ugreen'], [35, 5, 'Sony PlayStation 5 Pro 2TB Digital Console', 'Sony'],
  [38, 5, 'Logitech G Pro X Superlight 2 Wireless Gaming Mouse', 'Logitech'], [43, 4, 'Apple Watch Ultra 2 GPS + Cellular 49mm Titanium', 'Apple'],
].map(([id, category, name, brand]) => ({ id, category, name, brand, price: 100, oldPrice: null, stock: 1 }));
const ids = (q) => search(P, q, LABELS).found.map((p) => p.id);

test('search accepts small mistakes', () => {
  for (const [q, id] of [['samsng', 12], ['iphnoe', 10], ['mackbook', 1], ['playstaton', 35], ['logitec', 38], ['casqe', 19]]) assert.ok(ids(q).includes(id), q);
});

test('search knows common French, Arabic and Darija words', () => {
  for (const [q, want] of [['casque sony', [19]], ['écouteurs', [24]], ['montre', [43]], ['tablette', [17]], ['ordinateur portable', [1, 3]], ['souris', [38]], ['ساعة', [43]], ['الساعة', [43]], ['سماعات سوني', [19]], ['هاتف', [10, 12]], ['آيفون', [10]], ['شاحن', [28]], ['ps5', [35]], ['le prix iphone', [10]]]) {
    assert.deepEqual(ids(q).sort((a, b) => a - b), want, q);
  }
});

test('a search without a match offers the closest, and never invents one', () => {
  const near = search(P, 'sony laptop', LABELS);
  assert.equal(near.found.length, 0);
  assert.ok(near.closest.length && near.closest.every((p) => p.brand === 'Sony' || p.category === 1));
  assert.deepEqual(search(P, 'xyzqwe', LABELS), { found: [], closest: [] });
  assert.equal(ids('').length, P.length);
});

test('one settings file decides the zone of a city', () => {
  for (const c of ['Casablanca', ' casa ', 'CASABLANCA, Maârif', 'Casablanca Maarif', 'الدار البيضاء']) assert.equal(zoneForCity(c).id, 'casablanca', c);
  for (const c of ['Rabat', 'Casabianca', 'Fès', '']) assert.equal(zoneForCity(c).id, 'other', c);
  assert.equal(arrival(zoneById('other'), Date.parse('2027-01-02T12:00:00Z')), 'Mon 4 Jan to Wed 6 Jan');
});

test('the size drawing uses listed dimensions, or is skipped', () => {
  const of = (category, name, v, k = 'Dimensions Weight') => sizeOf(category, name, [[k, v]]);
  assert.deepEqual(of(2, 'Phone', '163.0 x 77.6 x 8.25 mm, 227 g'), { width: 77.6, height: 163, depth: 8.25, part: null });
  assert.deepEqual(of(2, 'Fold', 'Folded: 153.5 x 68.1 x 12.1 mm | Unfolded: 153.5 x 132.6 x 5.6 mm, 239 g'), { width: 68.1, height: 153.5, depth: 12.1, part: 'folded' });
  assert.deepEqual(of(6, 'Dock', '198 x 113 x 42 mm, 640 g'), { width: 198, height: 113, depth: 42, part: null });
  assert.equal(of(3, 'Speaker', '4.25 kg (9.37 lbs, 350 x 203 x 188 mm)', 'Weight').width, 350);
  for (const v of ['250 g (Soft fit leather)', 'Bulb: 110 x 60 mm, 72 g each | Bridge: 90 x 90 x 26 mm', '']) assert.equal(of(4, 'X', v), null, v);
});

test('the sheet keeps every line once', () => {
  const specs = [['Display', '6.9-inch OLED (x)'], ['Chipset', 'A18 (3nm)'], ['Storage', '512GB'], ['Battery Capacity', '4685 mAh (y)'], ['OS', 'iOS'], ['New Key', 'v']];
  assert.equal(groupSpecs(specs).flatMap((g) => g.rows).length, specs.length);
  assert.deepEqual(keySpecs(2, specs), [['Display', '6.9-inch OLED'], ['Chip', 'A18'], ['Storage', '512GB'], ['Battery', '4685 mAh']]);
});
