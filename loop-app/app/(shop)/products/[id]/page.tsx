import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { AddButton } from '@/components/shop/Bag';
import { getProduct, listProducts } from '@/lib/shop/catalog';
import { mad } from '@/lib/shop/format';
import { CATEGORY_LABELS, lookFor } from '@/lib/shop/showcase';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ id: string }> };

const load = cache(async (raw: string) => (/^\d{1,9}$/.test(raw) ? getProduct(Number(raw)) : null));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await load((await params).id);
  return product ? { title: product.name, description: product.description.slice(0, 155) } : { title: 'Not found' };
}

export default async function ProductPage({ params }: Props) {
  const product = await load((await params).id);
  if (!product) notFound();
  const look = lookFor(product.id, product.category);
  const near = (await listProducts())
    .filter((p) => p.category === product.category && p.id !== product.id && p.stock > 0)
    .sort((a, b) => Math.abs(a.price - product.price) - Math.abs(b.price - product.price))
    .slice(0, 4);
  return (
    <>
      <section className="pd" style={{ background: `radial-gradient(circle at 47% 48%,color-mix(in srgb,${look.color},#fff 22%),${look.color} 50%,color-mix(in srgb,${look.color},#0a1530 30%))`, color: look.light ? '#0a1530' : '#fff' }}>
        <div className="wd" lang="ar" aria-hidden="true">{look.word}</div>
        <div>
          <h1>{product.name}</h1>
          <p className="d">{product.description}</p>
        </div>
        <figure>{look.image ? <img src={look.image} alt={product.name} /> : <figcaption>Photo coming soon</figcaption>}</figure>
        <div className="side">
          <div className="disp">{mad(product.price)}</div>
          {product.oldPrice && <><s>{mad(product.oldPrice)}</s> Save {mad(product.oldPrice - product.price)}</>}
          <p className="stock">{product.stock < 1 ? 'Sold out' : product.stock <= 5 ? `Only ${product.stock} left` : 'In stock'}</p>
          <AddButton id={product.id} stock={product.stock} name={product.name} />
          <p style={{ marginTop: 12 }}>Pay in cash when it arrives.</p>
        </div>
      </section>
      <div className="buybar"><b>{mad(product.price)}</b><AddButton id={product.id} stock={product.stock} name={product.name} /></div>
      {product.specs.length > 0 && (
        <section className="sheet"><div className="in"><h2>Technical sheet</h2><dl>{product.specs.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div></section>
      )}
      {near.length > 0 && (
        <section className="cat">
          <div className="in">
            <h2>Close in price</h2>
            <div style={{ marginTop: 24 }}>
              {near.map((p) => {
                const l = lookFor(p.id, p.category);
                return (
                  <div className="row" key={p.id}>
                    <span className="th" aria-hidden="true" style={{ background: l.color, color: l.light ? '#0a1530' : '#fff' }}>{l.image ? <img src={l.image} alt="" /> : l.word}</span>
                    <b><Link href={`/products/${p.id}`}>{p.name}</Link></b>
                    <span className="p">{mad(p.price)}</span>
                    <Link className="cmp" href={`/compare?ids=${product.id},${p.id}`}>Compare</Link>
                    <AddButton id={p.id} stock={p.stock} name={p.name} label="Add" className="" />
                  </div>
                );
              })}
            </div>
            <Link className="btn" style={{ marginTop: 24 }} href={`/?cat=${product.category}#catalogue`}>All {CATEGORY_LABELS[product.category]?.toLowerCase() ?? 'products'}</Link>
          </div>
        </section>
      )}
    </>
  );
}
