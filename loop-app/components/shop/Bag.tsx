'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { mad } from '@/lib/shop/format';
import type { ShopProduct } from '@/lib/shop/catalog';

type Lines = Record<number, number>;
interface BagContext {
  lines: Lines;
  products: Map<number, ShopProduct>;
  count: number;
  total: number;
  ready: boolean;
  add(ids: number[]): void;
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
const LIMIT = 10;

/** Saves product ids and quantities only. Prices and stock are read again from the server. */
export function BagProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<Lines>({});
  const [products, setProducts] = useState<Map<number, ShopProduct>>(new Map());
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);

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
    } catch {
      // Private mode or a damaged value: start with an empty bag.
    }
    refresh().finally(() => setReady(true));
  }, [refresh]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(lines));
    } catch {
      // The bag still works for this visit.
    }
  }, [lines, ready]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const maxFor = useCallback((id: number) => Math.min(LIMIT, products.get(id)?.stock ?? LIMIT), [products]);

  const add = useCallback((ids: number[]) => {
    const fits = ids.filter((id) => (lines[id] ?? 0) < maxFor(id));
    if (fits.length) setLines((old) => fits.reduce((next, id) => ({ ...next, [id]: (next[id] ?? 0) + 1 }), { ...old }));
    if (fits.length < ids.length) setToast(fits.length ? 'Some products have no more stock.' : 'You already have all we can sell you.');
    else setToast(ids.length > 1 ? `${ids.length} products added to your bag` : `${products.get(ids[0])?.name ?? 'Product'} added`);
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

  const value = useMemo<BagContext>(() => {
    const entries = Object.entries(lines);
    return {
      lines, products, ready, add, change, refresh,
      count: entries.reduce((n, [, q]) => n + q, 0),
      total: entries.reduce((n, [id, q]) => n + (products.get(+id)?.price ?? 0) * q, 0),
      clear: () => setLines({}),
      open: () => dialog.current?.showModal(),
    };
  }, [lines, products, ready, add, change, refresh]);

  const close = () => dialog.current?.close();
  return (
    <Context.Provider value={value}>
      {children}
      <dialog ref={dialog} aria-labelledby="bag-title" onClick={(e) => e.target === dialog.current && close()}>
        <div className="dh">
          <h2 id="bag-title">Your bag</h2>
          <button className="round" onClick={close} aria-label="Close bag"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        </div>
        <div className="items">
          {value.count === 0 && <p>Nothing here yet. Pick something from the wall.</p>}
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
        </div>
        <div className="sum"><span>Total</span><span className="disp">{mad(value.total)}</span></div>
        {value.count > 0 && <Link className="btn" href="/checkout" onClick={close}>Order, pay on delivery</Link>}
      </dialog>
      <div id="toast" className={toast ? 'toast s' : 'toast'} role="status">{toast}</div>
    </Context.Provider>
  );
}

export function AddButton({ id, stock, name, label = 'Add to bag', className = 'btn' }: { id: number; stock: number; name: string; label?: string; className?: string }) {
  const { add } = useBag();
  return (
    <button className={className} disabled={stock < 1} onClick={() => add([id])} aria-label={stock < 1 ? `${name}, sold out` : `${label}: ${name}`}>
      {stock < 1 ? 'Sold out' : label}
    </button>
  );
}
