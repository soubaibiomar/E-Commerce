'use client';

import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { mad } from '@/lib/shop/format';
import { search } from '@/lib/shop/search';
import { CATEGORY_LABELS, lookFor, WALL_ORDER } from '@/lib/shop/showcase';
import type { ShopProduct } from '@/lib/shop/catalog';
import { AddButton } from './Bag';
import { Thumb } from './Thumb';

const SORTS = { featured: 'Featured', low: 'Price, low to high', high: 'Price, high to low', save: 'Biggest saving' } as const;
type Sort = keyof typeof SORTS;
const PAGE = 10;
const SUGGESTIONS = 6;
const PLACE = 'zeytech-list-v1';
const saving = (p: ShopProduct) => (p.oldPrice ?? p.price) - p.price;

// Set by the Back and Forward buttons, so only a real return moves the page.
let returned = false;
if (typeof window !== 'undefined') window.addEventListener('popstate', () => { returned = true; });

export default function Catalogue({ products }: { products: ShopProduct[] }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(0);
  const [sort, setSort] = useState<Sort>('featured');
  const [inStock, setInStock] = useState(false);
  const [all, setAll] = useState(false);
  const [compare, setCompare] = useState<number[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const goTo = useRef<number | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const typed = useDeferredValue(query);

  // Filters live in the address, so Back, refresh and shared links keep them.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    // Text typed before the page was ready is kept.
    setQuery(field.current?.value || (p.get('q') ?? ''));
    setCategory(Number(p.get('cat')) in CATEGORY_LABELS ? Number(p.get('cat')) : 0);
    const wanted = p.get('sort') ?? '';
    if (wanted in SORTS) setSort(wanted as Sort);
    setInStock(p.get('stock') === '1');
    try {
      const place = JSON.parse(sessionStorage.getItem(PLACE) ?? 'null');
      if (returned && place?.search === window.location.search) {
        setAll(place.all);
        setCompare(place.compare);
        goTo.current = place.y;
      }
    } catch {
      // No saved place: the page opens normally.
    }
    returned = false;
    setLoaded(true);
  }, []);
  // After the filtered list is on the page, so its height is right.
  useEffect(() => {
    if (!loaded || goTo.current === null) return;
    const y = goTo.current;
    goTo.current = null;
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'instant' })));
    return () => cancelAnimationFrame(frame);
  }, [loaded]);
  const remember = () => {
    returned = false;
    try {
      sessionStorage.setItem(PLACE, JSON.stringify({ search: window.location.search, y: window.scrollY, all, compare }));
    } catch {
      // Returning then starts at the top of the list.
    }
  };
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

  const result = useMemo(() => search(products, typed, CATEGORY_LABELS), [products, typed]);
  const found = useMemo(() => {
    const list = result.found.filter((p) => (!category || p.category === category) && (!inStock || p.stock > 0));
    if (sort === 'low') list.sort((a, b) => a.price - b.price);
    if (sort === 'high') list.sort((a, b) => b.price - a.price);
    if (sort === 'save') list.sort((a, b) => saving(b) - saving(a));
    return list;
  }, [result, category, sort, inStock]);
  const visible = all ? found : found.slice(0, PAGE);

  const suggestions = query.trim().length > 1 && typed.trim().length > 1 ? result.found.slice(0, SUGGESTIONS) : [];
  const showList = listOpen && suggestions.length > 0;
  // Matches hidden by a filter come first, then near matches, then the products on the wall.
  const related = result.found.length && typed.trim() ? result.found : result.closest;
  const closest = (related.length ? related : WALL_ORDER.flatMap((id) => products.find((p) => p.id === id && p.stock > 0) ?? [])).slice(0, 4);
  const categories = related.length ? [...new Set(related.map((p) => p.category))] : Object.keys(CATEGORY_LABELS).map(Number);

  const choose = (p: ShopProduct) => {
    setListOpen(false);
    remember();
    router.push(`/products/${p.id}`);
  };
  const clear = () => { setQuery(''); setCategory(0); setInStock(false); };

  const row = (p: ShopProduct) => {
    const picked = compare.includes(p.id);
    return (
      <div className="row" key={p.id}>
        <Thumb id={p.id} category={p.category} />
        <b><Link href={`/products/${p.id}`} onClick={remember}>{p.name}</Link><span className="st">{p.stock < 1 ? 'Sold out' : p.stock <= 5 ? `Only ${p.stock} left` : 'In stock'}</span></b>
        <span className="p">{p.oldPrice && <s>{p.oldPrice.toLocaleString('en-US')}</s>}{mad(p.price)}</span>
        <label className="cmp"><input type="checkbox" checked={picked} disabled={!picked && compare.length >= 3} onChange={() => setCompare((old) => (picked ? old.filter((id) => id !== p.id) : [...old, p.id]))} aria-label={`Compare ${p.name}`} />Compare</label>
        <AddButton id={p.id} stock={p.stock} name={p.name} label="Add" className="" />
      </div>
    );
  };

  return (
    <section className="cat" id="catalogue">
      <div className="in">
        <h2>All {products.length} products</h2>
        <div className="tools">
          <div className="find" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setListOpen(false); }}>
            <label className="sr" htmlFor="q">Search products</label>
            <input
              id="q"
              ref={field}
              type="search"
              placeholder="Search by name or brand"
              autoComplete="off"
              dir="auto"
              role="combobox"
              aria-expanded={showList}
              aria-controls="suggestions"
              aria-autocomplete="list"
              aria-activedescendant={showList && active >= 0 ? `s-${suggestions[active]?.id}` : undefined}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setAll(false); setActive(-1); setListOpen(true); }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  if (!suggestions.length) return;
                  e.preventDefault();
                  setListOpen(true);
                  const by = e.key === 'ArrowDown' ? 1 : -1;
                  // -1 is the field itself, between the last suggestion and the first.
                  setActive((old) => ((showList ? old : -1) + by + 1 + suggestions.length + 1) % (suggestions.length + 1) - 1);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (showList && suggestions[active]) choose(suggestions[active]);
                  else setListOpen(false);
                } else if (e.key === 'Escape' && showList) {
                  // The first Escape closes the list; the browser's own one then clears the field.
                  e.preventDefault();
                  setListOpen(false);
                }
              }}
            />
            <ul id="suggestions" role="listbox" aria-label="Suggested products" hidden={!showList}>
              {showList && suggestions.map((p, i) => (
                <li key={p.id} id={`s-${p.id}`} role="option" aria-selected={i === active} onPointerDown={(e) => e.preventDefault()} onClick={() => choose(p)}>
                  <Thumb id={p.id} category={p.category} fly={false} />
                  <span>{p.name}</span>
                  <b>{mad(p.price)}</b>
                </li>
              ))}
            </ul>
          </div>
          {[[0, 'All'] as const, ...Object.entries(CATEGORY_LABELS).map(([k, v]) => [Number(k), v] as const)].map(([key, label]) => (
            <button key={key} aria-pressed={category === key} onClick={() => { setCategory(key); setAll(false); }}>{label}</button>
          ))}
        </div>
        <div className="tools2">
          <label>Sort by<select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="cmp"><input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} />In stock only</label>
          <output aria-live="polite">{found.length === 1 ? '1 product' : `${found.length} products`}</output>
        </div>
        {visible.map(row)}
        {!found.length && (
          <div className="none">
            <p>{typed.trim() ? <>No product matches “<bdi>{typed.trim()}</bdi>”{category ? ` in ${CATEGORY_LABELS[category]}` : ''}.</> : 'No product matches these filters.'} <button className="plainbtn" onClick={clear}>Clear the filters</button></p>
            <h3>{related.length ? 'The closest products' : 'Products from the wall'}</h3>
            {closest.map(row)}
            <h3>Or open a category</h3>
            <div className="tools">{categories.map((c) => <button key={c} onClick={() => { clear(); setCategory(c); }}>{CATEGORY_LABELS[c]}</button>)}</div>
          </div>
        )}
        {visible.length < found.length && <button className="btn more" onClick={() => setAll(true)}>Show all {found.length}</button>}
        {compare.length > 0 && (
          <div className="cbar">
            <span>{compare.length} of 3 to compare</span>
            <span style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => setCompare([])} style={{ textDecoration: 'underline' }}>Clear</button>
              {compare.length > 1 ? <Link className="btn" href={`/compare?ids=${compare.join(',')}`} onClick={remember}>Compare</Link> : <span style={{ padding: '12px 16px' }}>Pick one more</span>}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
