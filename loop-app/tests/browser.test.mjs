// Real-browser tests against a running shop. They place orders, so use a test stack.
//   BASE_URL=http://localhost:3200 BROWSER=chrome|firefox|webkit npm run test:browser
// Firefox and WebKit come from `npx playwright-core install firefox webkit`. WebKit here is the
// engine on this computer. It is not Safari on a real iPhone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, test } from 'node:test';
import * as playwright from 'playwright-core';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const NAME = process.env.BROWSER ?? 'chrome';
const browser = await (NAME === 'chrome' ? playwright.chromium.launch({ channel: 'chrome' }) : playwright[NAME].launch());
after(() => browser.close());
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

/** Opens a page and fails the test if the page logs an error. */
async function visit(path, { width = 1440, height = 900, reduced = false, scale = 1, touch = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: touch, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  return { page, errors, done: async () => { assert.deepEqual(errors, []); await context.close(); } };
}
const bagCount = (page) => page.locator('#bag-button').textContent();
const mad = (n) => `${n.toLocaleString('en-US')} MAD`;
const price = async (id) => (await (await fetch(`${BASE}/api/products`)).json()).products.find((p) => p.id === id).price;
/** Samples a value on every frame from the click until it stops changing. Returns milliseconds. */
const settle = (page, click, read) => page.evaluate(([click, read]) => new Promise((done) => {
  const value = new Function(`return ${read}`);
  const start = performance.now();
  let last = value();
  let changed = 0;
  document.querySelector(click).click();
  const frame = () => {
    const now = value();
    if (now !== last) { last = now; changed = performance.now() - start; }
    if (performance.now() - start < 1200) requestAnimationFrame(frame);
    else done(Math.round(changed));
  };
  requestAnimationFrame(frame);
}), [click, read]);
const WALL = "getComputedStyle(document.querySelector('.wall')).transform";

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`${NAME} ${width}: a product is ordered from the home page without the wall or the ring`, async () => {
    const { page, done } = await visit('/', { width, height, touch: width < 800 });
    const each = await price(28);
    const all = page.getByRole('link', { name: 'See all products' });
    const box = await all.boundingBox();
    assert.ok(box.y + box.height < height, 'the button is on the first screen');
    await all.click();
    await page.fill('#q', 'chargeur ugren');
    await page.getByRole('option', { name: /Ugreen Nexode/ }).waitFor();
    await page.press('#q', 'ArrowDown');
    await page.press('#q', 'Enter');
    await page.waitForURL('**/products/28');
    assert.match(await page.locator('.terms').innerText(), /Casablanca: Free[\s\S]*Other cities: 45 MAD/);
    await page.locator('.side .btn').click();
    const panel = page.getByRole('region', { name: 'Added to your bag' });
    await panel.waitFor();
    assert.equal(await bagCount(page), 'Bag 1');
    assert.match(await panel.innerText(), /Ugreen Nexode[\s\S]*quantity 1/);
    await panel.getByRole('button', { name: 'View bag' }).click();
    await page.getByRole('radio', { name: /Other cities/ }).check();
    assert.match(await page.locator('dialog .sum').last().innerText(), new RegExp(mad(each + 45)), 'the total with delivery is known before checkout');
    await page.getByRole('link', { name: 'Order, pay on delivery' }).click();
    await page.waitForURL('**/checkout');
    await page.fill('[name=name]', 'Browser Test');
    await page.fill('[name=phone]', '06 12 34 56 78');
    await page.fill('[name=city]', 'Rabat');
    await page.fill('[name=address]', '12 rue du Test');
    await page.getByRole('button', { name: `Place the order, ${mad(each + 45)}` }).click();
    await page.getByRole('heading', { name: 'Your order is in' }).waitFor();
    const number = (await page.locator('.card .disp').innerText()).trim();
    assert.match(number, /^ZT-/);
    await page.goto(`${BASE}/orders`);
    await page.fill('[name=orderNumber]', number);
    await page.fill('[name=phone]', '0612345678');
    await page.getByRole('button', { name: 'Find my order' }).click();
    await page.locator('.steps').waitFor();
    assert.match(await page.locator('.card').innerText(), new RegExp(`Delivery\\s+45 MAD[\\s\\S]*${mad(each + 45)}`));
    await done();
  });
}

test(`${NAME}: wall motion is short and a new click interrupts it`, async () => {
  const { page, done } = await visit('/');
  // The middle of three rounds: one slow frame on a busy computer is not the animation.
  const rounds = { zoom: [], step: [], back: [] };
  for (let i = 0; i < 3; i++) {
    rounds.zoom.push(await settle(page, '.it', WALL));
    rounds.step.push(await settle(page, '.ctl .round:last-of-type', WALL));
    rounds.back.push(await settle(page, '.ctl .back', WALL));
  }
  console.log(`# measured ${NAME}: ${JSON.stringify(rounds)} ms`);
  const [zoom, step, back] = Object.values(rounds).map((r) => [...r].sort((a, b) => a - b)[1]);
  assert.ok(zoom > 50 && zoom <= 500, `zoom ${zoom}`);
  assert.ok(step > 50 && step <= 400, `step ${step}`);
  assert.ok(back > 50 && back <= 500, `back ${back}`);
  // The next frame after the click: price readable, button on top and enabled.
  const ready = await page.evaluate(() => new Promise((ok) => {
    document.querySelector('.it').click();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const button = document.querySelector('.buy .btn');
      const b = button.getBoundingClientRect();
      const shown = ['.buy .disp', '.buy .btn'].every((s) => { let o = 1; for (let e = document.querySelector(s); e; e = e.parentElement) { const c = getComputedStyle(e); o *= c.visibility === 'visible' ? Number(c.opacity) : 0; } return o === 1; });
      ok({ shown, onTop: button === document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2), moving: getComputedStyle(document.querySelector('.wall')).transform });
    }));
  }));
  assert.ok(ready.shown && ready.onTop, JSON.stringify(ready));
  // Three quick clicks end on the third product, in the time of one move.
  const quick = await page.evaluate(() => new Promise((ok) => {
    const next = document.querySelector('.ctl .round:last-of-type');
    next.click();
    setTimeout(() => next.click(), 90);
    setTimeout(() => { next.click(); setTimeout(() => ok([document.querySelector('.cnt').textContent, document.querySelector('.it.on').getAttribute('aria-label')]), 420); }, 180);
  }));
  assert.equal(quick[0], '4 of 6');
  const centre = await page.evaluate(() => { const b = document.querySelector('.it.on img').getBoundingClientRect(); return (b.x + b.width / 2) / innerWidth; });
  assert.ok(Math.abs(centre - 0.47) < 0.02, `the camera stopped on the last product: ${centre}`);
  await done();
});

test(`${NAME}: the picture flies to the bag, then the count changes and the panel stays`, async () => {
  const { page, done } = await visit('/products/10');
  const t = await page.evaluate(() => new Promise((ok) => {
    const bag = document.getElementById('bag-button');
    const start = performance.now();
    const seen = { count: 0, gone: 0, early: bag.textContent };
    document.querySelector('.side .btn').click();
    const frame = () => {
      const now = performance.now() - start;
      if (document.querySelector('.flying')) seen.flew = true;
      else if (seen.flew && !seen.gone) seen.gone = Math.round(now);
      if (!seen.count && bag.textContent === 'Bag 1') seen.count = Math.round(now);
      if (now < 1000) requestAnimationFrame(frame);
      else ok(seen);
    };
    requestAnimationFrame(frame);
  }));
  console.log(`# measured ${NAME}: flight ends ${t.gone} ms, count changes ${t.count} ms`);
  assert.equal(t.early, 'Bag 0');
  assert.ok(t.flew && t.gone >= 380 && t.gone <= 520, JSON.stringify(t));
  assert.ok(t.count >= 400 && t.count <= 540, JSON.stringify(t));
  await page.waitForTimeout(3500);
  assert.ok(await page.locator('.added').isVisible(), 'the panel waits for the customer');
  assert.match(await page.locator('#bag-news').textContent(), /added to your bag/);
  await done();
});

test(`${NAME}: the panel never covers the price, and the keyboard goes in and out`, async () => {
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844], [320, 640]]) {
    for (const path of ['/products/10', '/products/30', '/']) {
      const { page, done } = await visit(path, { width, height });
      if (path === '/') await page.locator('.it').first().click();
      await page.locator(path === '/' ? '.panel .btn' : '.side .btn').scrollIntoViewIfNeeded();
      await page.locator(path === '/' ? '.panel .btn' : '.side .btn').click();
      await page.locator('.added').waitFor();
      await page.waitForTimeout(300);
      const clear = await page.evaluate(() => {
        const a = document.querySelector('.added').getBoundingClientRect();
        const prices = [...document.querySelectorAll('.price .disp,.buy .disp,.buybar b')].map((e) => e.getBoundingClientRect()).filter((b) => b.height && b.top >= 60 && b.bottom <= innerHeight);
        return !prices.length || prices.some((b) => b.right <= a.left || b.left >= a.right || b.bottom <= a.top || b.top >= a.bottom);
      });
      assert.ok(clear, `${path} at ${width}: the panel covers the price`);
      await done();
    }
  }
  const { page, done } = await visit('/products/10');
  await page.locator('.side .btn').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement?.classList.contains('added'));
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.added').count(), 0);
  assert.ok(await page.locator('.side .btn').evaluate((e) => e === document.activeElement), 'focus returns to the button');
  await done();
});

test(`${NAME}: reduced motion shows the panel without a flight, and the story does not stick`, async () => {
  const { page, done } = await visit('/products/10', { reduced: true });
  const flew = await page.evaluate(() => new Promise((ok) => {
    let seen = false;
    new MutationObserver(() => { if (document.querySelector('.flying')) seen = true; }).observe(document.body, { childList: true });
    document.querySelector('.side .btn').click();
    setTimeout(() => ok(seen), 600);
  }));
  assert.equal(flew, false);
  assert.ok(await page.locator('.added').isVisible());
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  assert.ok((await settle(page, '.it', WALL)) < 60, 'the wall jumps');
  assert.equal(await page.locator('.stick').evaluate((e) => getComputedStyle(e).position), 'relative');
  await done();
});

test(`${NAME}: the headphone story is short, can be skipped, and is a normal section on phones`, async () => {
  const wide = await visit('/');
  const screens = await wide.page.evaluate(() => { const s = document.querySelector('.sound'); return (s.offsetHeight - s.querySelector('.stick').offsetHeight) / innerHeight; });
  assert.ok(screens > 0.5 && screens <= 1.5, `${screens} sticky screens`);
  await wide.page.locator('.sound').scrollIntoViewIfNeeded();
  await wide.page.getByRole('link', { name: 'Skip', exact: true }).click();
  await wide.page.waitForTimeout(200);
  const top = await wide.page.locator('#setup').evaluate((e) => e.getBoundingClientRect().top);
  assert.ok(Math.abs(top - 72) < 30, `the next section is at ${top}`);
  await wide.done();
  const phone = await visit('/', { width: 390, height: 844 });
  assert.equal(await phone.page.locator('.stick').evaluate((e) => getComputedStyle(e).position), 'relative');
  for (const n of [0, 1, 2]) assert.ok(await phone.page.locator(`.f${n}`).isVisible());
  await phone.done();
});

test(`${NAME}: returning from a product restores filters and place`, async () => {
  const { page, done } = await visit('/');
  await page.getByRole('button', { name: 'Gaming', exact: true }).click();
  await page.getByRole('checkbox', { name: 'In stock only' }).check();
  await page.fill('#q', 'pro');
  await page.press('#q', 'Escape');
  // The list follows the text a moment later.
  await page.waitForTimeout(500);
  const link = page.locator('.row b a').last();
  await link.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  const before = await page.evaluate(() => ({ y: Math.round(scrollY), rows: document.querySelectorAll('#catalogue .row').length, search: location.search }));
  await link.click();
  await page.waitForURL('**/products/*');
  await page.goBack();
  await page.locator('#catalogue .row').first().waitFor();
  await page.waitForTimeout(700);
  const now = await page.evaluate(() => ({ y: Math.round(scrollY), rows: document.querySelectorAll('#catalogue .row').length, search: location.search }));
  assert.deepEqual({ ...now, y: 0 }, { ...before, y: 0 });
  assert.ok(Math.abs(now.y - before.y) < 5, `${before.y} became ${now.y}`);
  assert.equal(await page.inputValue('#q'), 'pro');
  await done();
});

test(`${NAME}: an unknown search offers products and categories`, async () => {
  const { page, done } = await visit('/');
  for (const [q, heading] of [['sony laptop', 'The closest products'], ['xyzqwe', 'Products from the wall']]) {
    await page.fill('#q', q);
    await page.getByRole('heading', { name: heading }).waitFor();
    assert.ok((await page.locator('.none .row').count()) > 0 && (await page.locator('.none .tools button').count()) > 0);
  }
  await done();
});

test(`${NAME}: no overflow and no cut names from 320 to 1920, and at 200% zoom`, async () => {
  // 200% zoom gives the page half the width with twice the pixels.
  for (const [width, height, scale] of [[320, 640, 1], [390, 844, 1], [768, 1024, 1], [1440, 900, 1], [1920, 1080, 1], [720, 450, 2]]) {
    for (const path of ['/', '/products/10', '/products/19', '/products/23', '/products/29', '/products/30', '/products/38', '/checkout', '/credits', '/orders', '/compare?ids=10,12,14']) {
      const { page, done } = await visit(path, { width, height, scale });
      const check = async (where) => {
        const bad = await page.evaluate(() => {
          const out = [];
          const wide = document.documentElement.scrollWidth - innerWidth;
          if (wide > 0) out.push(`page is ${wide}px too wide`);
          for (const e of document.querySelectorAll('h1,h2,h3,.disp,.tag,.price,.btn,.row b,.nm,dd')) {
            const c = getComputedStyle(e);
            const b = e.getBoundingClientRect();
            if (c.visibility === 'hidden' || !b.width || e.closest('dialog:not([open]),.ctable')) continue;
            const range = document.createRange();
            range.selectNodeContents(e);
            const t = range.getBoundingClientRect();
            if (t.left < -1 || t.right > innerWidth + 1) out.push(`${e.className || e.tagName} "${e.textContent.slice(0, 30)}" ${Math.round(t.left)}..${Math.round(t.right)}`);
          }
          return out;
        });
        assert.deepEqual(bad, [], `${where} at ${width}`);
      };
      await check(path);
      if (path === '/') {
        await page.locator('.it').first().click();
        for (let i = 0; i < 6; i++) {
          await page.waitForTimeout(430);
          await check(`wall product ${i + 1}`);
          const apart = await page.evaluate(() => { const a = document.querySelector('.pn h2').getBoundingClientRect(); const b = document.querySelector('.buy .disp').getBoundingClientRect(); return a.right <= b.left || a.bottom <= b.top; });
          assert.ok(apart, `name and price are apart, product ${i + 1} at ${width}`);
          await page.locator('.ctl .round').last().click();
        }
      }
      await done();
    }
  }
});

test(`${NAME}: photos by other people load and name their author and licence`, async () => {
  for (const [id, author, licence, note] of [[23, 'Hajoon0102', 'CC BY-SA 4.0', /USB-C case/], [38, 'Solomon203', 'CC BY-SA 4.0', /pink/], [41, 'Sonson2', 'CC0 1.0', /./], [43, 'Pangalau', 'CC BY-SA 4.0', /another strap/]]) {
    const { page, done } = await visit(`/products/${id}`);
    if (id === 43) await page.getByRole('button', { name: 'On a stand' }).click();
    await page.waitForFunction(() => document.querySelector('.shot img')?.naturalWidth > 500);
    const text = await page.locator('.phnote').innerText();
    assert.ok(text.includes(author) && text.includes(licence) && note.test(text), text);
    await page.goto(`${BASE}/credits`, { waitUntil: 'networkidle' });
    const entry = page.locator('.credits li', { hasText: author });
    assert.match(await entry.innerText(), new RegExp(licence));
    assert.match(await entry.locator('h2 a').getAttribute('href'), /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.credits img')].every((i) => i.naturalWidth > 0)));
    await done();
  }
});

test(`${NAME}: no serious accessibility problem`, async () => {
  for (const width of [1440, 390]) {
    for (const path of ['/', '/products/10', '/products/19', '/products/23', '/products/30', '/products/38', '/products/41', '/checkout', '/orders', '/compare?ids=10,38', '/credits', '/staff/login']) {
      const { page, done } = await visit(path, { width, reduced: true });
      const scan = async (where) => {
        await page.evaluate(AXE);
        const found = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 3).map((n) => `${n.target} ${n.any[0]?.message ?? ''}`) })));
        assert.deepEqual(found.filter((v) => ['serious', 'critical'].includes(v.impact)), [], `${where} at ${width}`);
        for (const v of found) console.log(`# ${v.impact} ${v.id} on ${where} at ${width}: ${v.nodes[0]}`);
      };
      await scan(path);
      if (path === '/products/10') {
        await page.locator('.spot').first().click();
        await page.locator('.side .btn').click();
        await page.locator('.added').waitFor();
        await scan('product with the panel open');
        await page.getByRole('button', { name: 'View bag' }).click();
        await scan('bag');
        await page.keyboard.press('Escape');
        await page.goto(`${BASE}/checkout`, { waitUntil: 'networkidle' });
        await scan('checkout with a product');
      }
      if (path === '/') {
        await page.fill('#q', 'casque');
        await page.getByRole('option').first().waitFor();
        await scan('search suggestions');
        await page.press('#q', 'Escape');
        await page.evaluate(() => scrollTo(0, 0));
        for (let i = 0; i < 6; i++) { await (i ? page.locator('.ctl .round').last() : page.locator('.it').first()).click(); await page.waitForTimeout(100); await scan(`wall product ${i + 1}`); }
      }
      await done();
    }
  }
});
