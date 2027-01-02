import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache, Fragment } from 'react';
import { AddButton } from '@/components/shop/Bag';
import Gallery from '@/components/shop/Gallery';
import { Thumb } from '@/components/shop/Thumb';
import { getProduct, listProducts } from '@/lib/shop/catalog';
import { arrival, feeText, TERMS } from '@/lib/shop/delivery';
import { mad } from '@/lib/shop/format';
import { groupSpecs, keySpecs, sizeOf, specLabel } from '@/lib/shop/sheet';
import { CATEGORY_LABELS, lookFor } from '@/lib/shop/showcase';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ id: string }> };

const load = cache(async (raw: string) => (/^\d{1,9}$/.test(raw) ? getProduct(Number(raw)) : null));

/** "WH-1000XM5" stays on one line; a longer word may still break. */
const words = (name: string) =>
  name.split(' ').map((w, i) => <Fragment key={i}>{i > 0 && ' '}{w.includes('-') && w.length < 13 ? <span style={{ whiteSpace: 'nowrap' }}>{w}</span> : w}</Fragment>);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await load((await params).id);
  return product ? { title: product.name, description: product.description.slice(0, 155) } : { title: 'Not found' };
}

export default async function ProductPage({ params }: Props) {
  const product = await load((await params).id);
  if (!product) notFound();
  const look = lookFor(product.id, product.category);
  const size = sizeOf(product.category, product.name, product.specs);
  const category = CATEGORY_LABELS[product.category] ?? 'Products';
  const ownWarranty = product.specs.find(([k]) => k === 'Warranty')?.[1];
  const warranty = ownWarranty ?? TERMS.warranty;
  const near = (await listProducts())
    .filter((p) => p.category === product.category && p.id !== product.id && p.stock > 0)
    .sort((a, b) => Math.abs(a.price - product.price) - Math.abs(b.price - product.price))
    .slice(0, 4);
  return (
    <>
      <nav className="crumb" aria-label="Breadcrumb">
        <ol>
          <li><Link href="/">Home</Link></li>
          <li><Link href={`/?cat=${product.category}#catalogue`}>{category}</Link></li>
          <li aria-current="page">{product.name}</li>
        </ol>
      </nav>
      <section className="pd">
        <Gallery id={product.id} category={product.category} name={product.name} look={look} size={size} />
        <div className="side">
          <h1>{words(product.name)}</h1>
          <div className="price"><span className="disp">{mad(product.price)}</span>{product.oldPrice && <span><s>{mad(product.oldPrice)}</s> Save {mad(product.oldPrice - product.price)}</span>}</div>
          <p className="stock">{product.stock < 1 ? 'Sold out' : product.stock <= 5 ? `Only ${product.stock} left` : 'In stock'}</p>
          <dl className="keys">{keySpecs(product.category, product.specs).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <dl className="terms">
            <div><dt>Delivery</dt><dd>{TERMS.zones.map((z) => <span key={z.id}><b>{z.label}: {feeText(z.fee)}</b><br />Estimated {arrival(z)}</span>)}</dd></div>
            <div><dt>Returns</dt><dd>Within {TERMS.returnDays} days of delivery</dd></div>
            <div><dt>Warranty</dt><dd>{warranty}</dd></div>
          </dl>
          {TERMS.demo && <small className="demo">{ownWarranty ? 'Delivery and returns' : 'Delivery, returns and warranty'} are sample terms for this demo.</small>}
          <AddButton id={product.id} stock={product.stock} name={product.name} />
          <p className="cod">Pay in cash when it arrives.</p>
        </div>
      </section>
      <section className="sheet">
        <div className="in">
          <h2>Technical sheet</h2>
          <p className="about">{product.description}</p>
          <div className="groups">
            {groupSpecs(product.specs).map((g) => (
              <section key={g.title}><h3>{g.title}</h3><dl>{g.rows.map(([k, v]) => <div key={k}><dt>{specLabel(k)}</dt><dd>{v}</dd></div>)}</dl></section>
            ))}
          </div>
        </div>
      </section>
      <section className="faq">
        <div className="in">
          <h2>Before you order</h2>
          <details><summary>What will I pay in total?</summary><p>{TERMS.zones.map((z) => `${z.label}: ${mad(product.price + z.fee)}${z.fee ? `, with ${feeText(z.fee)} for delivery` : ', delivery is free'}.`).join(' ')}</p></details>
          <details><summary>When do I pay?</summary><p>In cash, when the order arrives. The site never asks for a card.</p></details>
          <details><summary>Do I need an account?</summary><p>No. Your order number and your phone number open your order on the <Link href="/orders">order page</Link>.</p></details>
          <details><summary>Can I return it?</summary><p>Within {TERMS.returnDays} days of delivery.{TERMS.demo && ' This is a sample term for the demo.'}</p></details>
          <details><summary>Is this a real shop?</summary><p>No. ZeyTech is a prototype with a fictional brand, and it doesn’t ship real products.</p></details>
          <p style={{ marginTop: 24 }}><a href={`mailto:${TERMS.email}`}>Contact the shop</a>{TERMS.demo && ' (sample address, it receives no mail)'}</p>
        </div>
      </section>
      {near.length > 0 && (
        <section className="cat">
          <div className="in">
            <h2>Close in price</h2>
            <div style={{ marginTop: 24 }}>
              {near.map((p) => {
                return (
                  <div className="row" key={p.id}>
                    <Thumb id={p.id} category={p.category} />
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
      <div className="buybar"><b>{mad(product.price)}</b><AddButton id={product.id} stock={product.stock} name={product.name} /></div>
    </>
  );
}
