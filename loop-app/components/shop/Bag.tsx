'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ShopProduct } from '@/lib/shop/catalog';
import { arrival, feeText, TERMS, zoneById, type Zone, type ZoneId } from '@/lib/shop/delivery';
import { mad } from '@/lib/shop/format';
import { MOTION, reducedMotion } from '@/lib/shop/motion';
import { lookFor } from '@/lib/shop/showcase';

type Lines = Record<number, number>;
interface BagContext {
  lines: Lines;
  products: Map<number, ShopProduct>;
  /** Units in the bag, without those still flying to it. */
  count: number;
  /** Products only. */
  subtotal: number;
  /** The zone chosen in the bag. Checkout uses the typed city instead. */
  zone: Zone;
  ready: boolean;
  add(ids: number[], from?: HTMLElement, byKeyboard?: boolean): void;
  change(id: number, by: number): void;
  clear(): void;
  open(): void;
  refresh(): Promise<void>;
}

const Context = createContext<BagContext | null>(null);
export const useBag = () => {
  const value = useContext(Context);
  if (!value) throw new Error('useBag needs BagProvider');
  return value;
};

const KEY = 'zeytech-bag-v1';
const ZONE_KEY = 'zeytech-zone-v1';
const LIMIT = 10;

/** Sends a copy of the nearest visible picture of the product to the bag button. */
async function fly(id: number, from: HTMLElement) {
  const bag = document.getElementById('bag-button')?.getBoundingClientRect();
  const start = from.getBoundingClientRect();
  const away = (box: DOMRect) => Math.hypot(box.x + box.width / 2 - start.x, box.y + box.height / 2 - start.y);
  const [source] = [...document.querySelectorAll<HTMLElement>(`[data-fly="${id}"]`)]
    .filter((el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
    .map((el) => ({ el, box: el.getBoundingClientRect() }))
    .filter(({ box }) => box.width > 0 && box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth)
    .sort((a, b) => away(a.box) - away(b.box));
  if (!source || !bag || reducedMotion()) return;
  const { el, box } = source;
  const copy = el.cloneNode(true) as HTMLElement;
  copy.removeAttribute('data-fly');
  copy.setAttribute('aria-hidden', 'true');
  copy.classList.add('flying');
  Object.assign(copy.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  document.body.append(copy);
  const x = bag.x + bag.width / 2 - box.x - box.width / 2;
  const y = bag.y + bag.height / 2 - box.y - box.height / 2;
  const small = 30 / Math.max(box.width, box.height);
  const duration = MOTION.fly * 1000;
  copy.animate(
    [
      { transform: 'none', opacity: 1 },
      { transform: `translate(${x * 0.45}px,${y * 0.6}px) scale(${(1 + small) / 2.4})`, opacity: 1, offset: 0.5 },
      { transform: `translate(${x}px,${y}px) scale(${small})`, opacity: 0.6 },
    ],
    { duration, easing: 'cubic-bezier(.4,0,.4,1)', fill: 'forwards' },
  );
  // A timer, because an animation in a hidden tab may never report its end.
  await new Promise((done) => setTimeout(done, duration));
  copy.remove();
}

/** Saves product ids and quantities only. Prices and stock are read again from the server. */
export function BagProvider({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [lines, setLines] = useState<Lines>({});
  const [products, setProducts] = useState<Map<number, ShopProduct>>(new Map());
  const [ready, setReady] = useState(false);
  const [zoneId, setZoneId] = useState<ZoneId>(TERMS.zones[0].id);
  const [toast, setToast] = useState('');
  const [inFlight, setInFlight] = useState(0);
  const [added, setAdded] = useState<{ ids: number[]; side: 'top' | 'bottom' } | null>(null);
  const [news, setNews] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);

  // Added from the keyboard: the focus moves once the panel is on the page.
  useEffect(() => {
    if (added && returnTo.current) panel.current?.focus({ preventScroll: true });
  }, [added]);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch('/api/products', { cache: 'no-store' });
      if (!r.ok) throw new Error(String(r.status));
      const d: { products: ShopProduct[] } = await r.json();
      setProducts(new Map(d.products.map((p) => [p.id, p])));
    } catch {
      setToast('Prices could not be loaded. Refresh the page.');
    }
  }, []);

  useEffect(() => {
    try {
      const saved: Record<string, unknown> = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      setLines(Object.fromEntries(
        Object.entries(saved).filter(([id, q]) => Number(id) > 0 && Number.isInteger(q) && Number(q) > 0),
      ) as Lines);
      const zone = TERMS.zones.find((z) => z.id === localStorage.getItem(ZONE_KEY));
      if (zone) setZoneId(zone.id);
    } catch {
      // Private mode or a damaged value: start with an empty bag.
    }
    refresh().finally(() => setReady(true));
  }, [refresh]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(lines));
      localStorage.setItem(ZONE_KEY, zoneId);
    } catch {
      // The bag still works for this visit.
    }
  }, [lines, zoneId, ready]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const maxFor = useCallback((id: number) => Math.min(LIMIT, products.get(id)?.stock ?? LIMIT), [products]);

  const add = useCallback(async (ids: number[], from?: HTMLElement, byKeyboard = false) => {
    const fits = ids.filter((id) => (lines[id] ?? 0) < maxFor(id));
    if (fits.length < ids.length) setToast(fits.length ? 'Some products have no more stock.' : 'You already have all we can sell you.');
    if (!fits.length) return;
    // Saved at once, so leaving the page during the flight loses nothing. Only the number waits.
    setLines((old) => fits.reduce((next, id) => ({ ...next, [id]: (next[id] ?? 0) + 1 }), { ...old }));
    // On a phone the panel opens at the far end of the screen from the button, which sits beside the price.
    const side = from && from.getBoundingClientRect().top < window.innerHeight / 2 ? 'bottom' : 'top';
    if (from) {
      setInFlight((n) => n + fits.length);
      await fly(fits[0], from);
      setInFlight((n) => n - fits.length);
    }
    returnTo.current = byKeyboard ? from ?? null : null;
    setAdded({ ids: fits, side });
    setNews(fits.length > 1 ? `${fits.length} products added to your bag.` : `${products.get(fits[0])?.name ?? 'Product'} added to your bag. Quantity ${(lines[fits[0]] ?? 0) + 1}.`);
  }, [lines, products, maxFor]);

  const change = useCallback((id: number, by: number) => {
    setLines((old) => {
      const quantity = by > 0 ? Math.min(maxFor(id), (old[id] ?? 0) + by) : (old[id] ?? 0) + by;
      const next = { ...old };
      if (quantity > 0) next[id] = quantity;
      else delete next[id];
      return next;
    });
  }, [maxFor]);

  const closePanel = useCallback(() => {
    setAdded(null);
    setNews('');
    if (panel.current?.contains(document.activeElement)) returnTo.current?.focus({ preventScroll: true });
    returnTo.current = null;
  }, []);
  const open = useCallback(() => {
    closePanel();
    dialog.current?.showModal();
  }, [closePanel]);

  const zone = zoneById(zoneId);
  const value = useMemo<BagContext>(() => {
    const entries = Object.entries(lines);
    return {
      lines, products, ready, zone, add, change, refresh, open,
      count: entries.reduce((n, [, q]) => n + q, 0) - inFlight,
      subtotal: entries.reduce((n, [id, q]) => n + (products.get(+id)?.price ?? 0) * q, 0),
      clear: () => setLines({}),
    };
  }, [lines, products, ready, zone, inFlight, add, change, refresh, open]);

  const close = () => dialog.current?.close();
  const filled = Object.keys(lines).length > 0;
  const shown = added?.ids.filter((id) => lines[id]) ?? [];
  const first = products.get(shown[0]);
  const look = first && lookFor(first.id, first.category);
  return (
    <Context.Provider value={value}>
      {children}
      {first && look && path !== '/checkout' && (
        <section
          ref={panel}
          className={`added ${added!.side}`}
          aria-label="Added to your bag"
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            closePanel();
          }}
        >
          <span className="th" aria-hidden="true" style={{ background: look.color, color: look.light ? '#0a1530' : '#fff' }}>{look.image ? <img src={look.small} className={look.full ? 'full' : undefined} alt="" /> : look.word}</span>
          <div className="what">
            <b>{shown.length > 1 ? `${shown.length} products added` : first.name}</b>
            {shown.length > 1
              ? <span>{mad(shown.reduce((n, id) => n + (products.get(id)?.price ?? 0), 0))}</span>
              : <span>{mad(first.price)}, quantity {lines[first.id]}</span>}
          </div>
          <button className="x" onClick={closePanel} aria-label="Close this message"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
          <p className="sub"><span>Bag subtotal</span><b>{mad(value.subtotal)}</b></p>
          <div className="acts">
            <Link className="btn gold" href="/checkout" onClick={closePanel}>Order</Link>
            <button className="btn" onClick={open}>View bag</button>
            <button className="plainbtn" onClick={closePanel}>Keep shopping</button>
          </div>
        </section>
      )}
      <dialog ref={dialog} aria-labelledby="bag-title" onClick={(e) => e.target === dialog.current && close()}>
        <div className="dh">
          <h2 id="bag-title">Your bag</h2>
          <button className="round" onClick={close} aria-label="Close bag"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        </div>
        <div className="items">
          {!filled && <p>Nothing here yet. Pick something from the wall or the catalogue.</p>}
          {Object.entries(lines).map(([id, quantity]) => {
            const p = products.get(+id);
            return (
              <div className="ln" key={id}>
                <div><b>{p?.name ?? 'No longer sold'}</b><br />{p && mad(p.price * quantity)}</div>
                <button onClick={() => change(+id, -1)} aria-label={`Remove one ${p?.name ?? 'product'}`}>−</button>
                <span>{quantity}</span>
                <button disabled={quantity >= maxFor(+id)} onClick={() => change(+id, 1)} aria-label={`Add one ${p?.name ?? 'product'}`}>+</button>
              </div>
            );
          })}
          {filled && (
            <fieldset className="zones">
              <legend>Deliver to</legend>
              {TERMS.zones.map((z) => (
                <label key={z.id}>
                  <input type="radio" name="zone" checked={z.id === zoneId} onChange={() => setZoneId(z.id)} />
                  <span><b>{z.label}</b><br />Estimated {arrival(z)}</span>
                  <b>{feeText(z.fee)}</b>
                </label>
              ))}
            </fieldset>
          )}
        </div>
        {filled && <div className="sum small"><span>Products</span><span>{mad(value.subtotal)}</span></div>}
        {filled && <div className="sum small"><span>Delivery, {zone.label}</span><span>{feeText(zone.fee)}</span></div>}
        <div className="sum" aria-live="polite"><span>Total</span><span className="disp">{mad(value.subtotal + (filled ? zone.fee : 0))}</span></div>
        {filled && <Link className="btn" href="/checkout" onClick={close}>Order, pay on delivery</Link>}
        {filled && TERMS.demo && <small className="demo">Sample delivery terms for this demo.</small>}
      </dialog>
      <div id="toast" className={toast ? 'toast s' : 'toast'} role="status">{toast}</div>
      <div className="sr" role="status" id="bag-news">{news}</div>
    </Context.Provider>
  );
}

export function AddButton({ id, stock, name, label = 'Add to bag', className = 'btn' }: { id: number; stock: number; name: string; label?: string; className?: string }) {
  const { add } = useBag();
  return (
    <button className={className} disabled={stock < 1} onClick={(e) => add([id], e.currentTarget, e.detail === 0)} aria-label={stock < 1 ? `${name}, sold out` : `${label}: ${name}`}>
      {stock < 1 ? 'Sold out' : label}
    </button>
  );
}
