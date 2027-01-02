import type { Metadata } from 'next';
import Link from 'next/link';
import { AddButton } from '@/components/shop/Bag';
import { getProduct } from '@/lib/shop/catalog';
import { mad } from '@/lib/shop/format';
import { lookFor } from '@/lib/shop/showcase';

export const metadata: Metadata = { title: 'Compare', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ ids?: string | string[] }> }) {
  const { ids } = await searchParams;
  const wanted = [...new Set(String(ids ?? '').split(',').filter((s) => /^\d{1,9}$/.test(s)).map(Number))].slice(0, 3);
  const products = (await Promise.all(wanted.map(getProduct))).filter((p) => p !== null);
  const keys = [...new Set(products.flatMap((p) => p.specs.map(([k]) => k)))];
  return (
    <div className="page"><div className="in">
      <h1>Side by side</h1>
      {products.length < 2 ? (
        <><p style={{ margin: '16px 0 24px' }}>Pick at least two products in the catalogue.</p><Link className="btn" href="/#catalogue">Open the catalogue</Link></>
      ) : (
        <div className="ctable" tabIndex={0} role="region" aria-label="Comparison table">
          <table>
            <thead><tr><td />{products.map((p) => { const l = lookFor(p.id, p.category); return <th scope="col" key={p.id}>{l.image && <img src={l.image} className={l.full ? 'full' : undefined} alt="" />}<Link href={`/products/${p.id}`} style={{ color: 'inherit' }}>{p.name}</Link></th>; })}</tr></thead>
            <tbody>
              <tr><th scope="row">Price</th>{products.map((p) => <td key={p.id}><b>{mad(p.price)}</b></td>)}</tr>
              <tr><th scope="row">Stock</th>{products.map((p) => <td key={p.id}>{p.stock ? 'In stock' : 'Sold out'}</td>)}</tr>
              {keys.map((k) => <tr key={k}><th scope="row">{k}</th>{products.map((p) => <td key={p.id}>{p.specs.find(([s]) => s === k)?.[1] ?? 'Not listed'}</td>)}</tr>)}
              <tr><td />{products.map((p) => <td key={p.id}><AddButton id={p.id} stock={p.stock} name={p.name} /></td>)}</tr>
            </tbody>
          </table>
        </div>
      )}
    </div></div>
  );
}
