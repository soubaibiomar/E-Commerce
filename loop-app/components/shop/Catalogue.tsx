'use client';

import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { mad } from '@/lib/shop/format';
import { CATEGORY_LABELS, lookFor } from '@/lib/shop/showcase';
import type { ShopProduct } from '@/lib/shop/catalog';
import { AddButton } from './Bag';

const SORTS = { featured: 'Featured', low: 'Price, low to high', high: 'Price, high to low', save: 'Biggest saving' } as const;
type Sort = keyof typeof SORTS;
const PAGE = 10;
const saving = (p: ShopProduct) => (p.oldPrice ?? p.price) - p.price;
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export default function Catalogue({ products }: { products: ShopProduct[] }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(0);
  const [sort, setSort] = useState<Sort>('featured');
  const [inStock, setInStock] = useState(false);
  const [all, setAll] = useState(false);
  const [compare, setCompare] = useState<number[]>([]);
  const [loaded, setLoaded] = useState(false);
  const search = useDeferredValue(query);

  // Filters live in the address, so Back, refresh and shared links keep them.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    setQuery(p.get('q') ?? '');
    setCategory(Number(p.get('cat')) in CATEGORY_LABELS ? Number(p.get('cat')) : 0);
    const wanted = p.get('sort') ?? '';
    if (wanted in SORTS) setSort(wanted as Sort);
    setInStock(p.get('stock') === '1');
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    const p = new URLSearchParams();
    if (query) p.set('q', query);
    if (category) p.set('cat', String(category));
    if (sort !== 'featured') p.set('sort', sort);
    if (inStock) p.set('stock', '1');
    const text = p.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${text ? `?${text}` : ''}${window.location.hash}`);
  }, [loaded, query, category, sort, inStock]);

  const found = useMemo(() => {
    const words = plain(search).split(/\s+/).filter(Boolean);
    const list = products.filter((p) => {
      const text = plain(`${p.name} ${p.brand} ${CATEGORY_LABELS[p.category] ?? ''}`);
      return (!category || p.category === category) && (!inStock || p.stock > 0) && words.every((w) => text.includes(w));
    });
    if (sort === 'low') list.sort((a, b) => a.price - b.price);
    if (sort === 'high') list.sort((a, b) => b.price - a.price);
    if (sort === 'save') list.sort((a, b) => saving(b) - saving(a));
    return list;
  }, [products, search, category, sort, inStock]);
  const visible = all ? found : found.slice(0, PAGE);

  return (
    <section className="cat" id="catalogue">
      <div className="in">
        <h2>All {products.length} products</h2>
        <div className="tools">
          <label className="sr" htmlFor="q">Search products</label>
          <input id="q" type="search" placeholder="Search by name or brand" value={query} onChange={(e) => { setQuery(e.target.value); setAll(false); }} />
          {[[0, 'All'] as const, ...Object.entries(CATEGORY_LABELS).map(([k, v]) => [Number(k), v] as const)].map(([key, label]) => (
            <button key={key} aria-pressed={category === key} onClick={() => { setCategory(key); setAll(false); }}>{label}</button>
          ))}
        </div>
        <div className="tools2">
          <label>Sort by<select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="cmp"><input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} />In stock only</label>
          <output aria-live="polite">{found.length === 1 ? '1 product' : `${found.length} products`}</output>
        </div>
        {visible.map((p) => {
          const look = lookFor(p.id, p.category);
          const picked = compare.includes(p.id);
          return (
            <div className="row" key={p.id}>
              <span className="th" aria-hidden="true" style={{ background: look.color, color: look.light ? '#0a1530' : '#fff' }}>{look.image ? <img src={look.image} alt="" loading="lazy" /> : look.word}</span>
              <b><Link href={`/products/${p.id}`}>{p.name}</Link><span className="st">{p.stock < 1 ? 'Sold out' : p.stock <= 5 ? `Only ${p.stock} left` : 'In stock'}</span></b>
              <span className="p">{p.oldPrice && <s>{p.oldPrice.toLocaleString('en-US')}</s>}{mad(p.price)}</span>
              <label className="cmp"><input type="checkbox" checked={picked} disabled={!picked && compare.length >= 3} onChange={() => setCompare((old) => (picked ? old.filter((id) => id !== p.id) : [...old, p.id]))} aria-label={`Compare ${p.name}`} />Compare</label>
              <AddButton id={p.id} stock={p.stock} name={p.name} label="Add" className="" />
            </div>
          );
        })}
        {!found.length && (
          <p>No product matches. <button style={{ textDecoration: 'underline', fontWeight: 600, minHeight: 44 }} onClick={() => { setQuery(''); setCategory(0); setInStock(false); }}>Clear the filters</button></p>
        )}
        {visible.length < found.length && <button className="btn more" onClick={() => setAll(true)}>Show all {found.length}</button>}
        {compare.length > 0 && (
          <div className="cbar">
            <span>{compare.length} of 3 to compare</span>
            <span style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => setCompare([])} style={{ textDecoration: 'underline' }}>Clear</button>
              {compare.length > 1 ? <Link className="btn" href={`/compare?ids=${compare.join(',')}`}>Compare</Link> : <span style={{ padding: '12px 16px' }}>Pick one more</span>}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
