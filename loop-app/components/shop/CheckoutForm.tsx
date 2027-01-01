'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { mad } from '@/lib/shop/format';
import { useBag } from './Bag';

const FIELDS = [
  { name: 'name', label: 'Full name', autoComplete: 'name', type: 'text' },
  { name: 'phone', label: 'Phone', autoComplete: 'tel', type: 'tel' },
  { name: 'city', label: 'City', autoComplete: 'address-level2', type: 'text' },
  { name: 'address', label: 'Delivery address', autoComplete: 'street-address', type: 'text' },
] as const;

export default function CheckoutForm() {
  const { lines, products, count, total, ready, clear, refresh, open } = useBag();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ orderNumber: string; total: number } | null>(null);
  // One key per bag: sending the same bag twice can never create two orders.
  const attempt = useRef({ bag: '', key: '' });

  if (done) {
    return (
      <div className="two" style={{ marginTop: 0 }}>
        <div><h1>Your order is in</h1><p style={{ margin: '16px 0 24px', maxWidth: '44ch' }}>Keep this number. With your phone number, it lets you follow the order.</p><Link className="btn" href="/orders">Follow this order</Link></div>
        <div className="card" role="status"><span>Order number</span><div className="disp" style={{ marginTop: 4 }}>{done.orderNumber}</div><div className="l" style={{ marginTop: 20 }}><span>To pay on delivery</span><span>{mad(done.total)}</span></div></div>
      </div>
    );
  }
  if (!ready) return <><h1>Your order</h1><p>Loading your bag…</p></>;
  if (!count) return <><h1>Your bag is empty</h1><p style={{ margin: '16px 0 24px' }}>Add something first, then come back here.</p><Link className="btn" href="/#catalogue">Open the catalogue</Link></>;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    setBusy(true);
    setErrors({});
    setProblem('');
    const bag = JSON.stringify(lines);
    if (attempt.current.bag !== bag) {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 15) | 64;
      bytes[8] = (bytes[8] & 63) | 128;
      const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
      attempt.current = { bag, key: hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5') };
    }
    try {
      const r = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...Object.fromEntries(new FormData(form)),
          idempotencyKey: attempt.current.key,
          items: Object.entries(lines).map(([id, quantity]) => ({ id: Number(id), quantity })),
        }),
      });
      const body = await r.json();
      if (r.ok) {
        setDone(body);
        clear();
        window.scrollTo(0, 0);
        return;
      }
      const fields: Record<string, string> = body.error?.fields ?? {};
      setErrors(fields);
      const first = FIELDS.find((f) => fields[f.name]);
      if (first) (form.elements.namedItem(first.name) as HTMLInputElement).focus();
      else {
        const name = products.get(body.error?.productId)?.name;
        setProblem(name ? `${name} is no longer available in that quantity. Change your bag and try again.` : body.error?.message ?? 'The order was not placed. Try again.');
        await refresh();
      }
    } catch {
      setProblem('No connection. Your details are still here, so you can try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Where should it go?</h1>
      <div className="two">
        <form className="form" onSubmit={submit} noValidate>
          {FIELDS.map((f) => (
            <label key={f.name}>{f.label}
              <input name={f.name} type={f.type} autoComplete={f.autoComplete} placeholder={f.name === 'phone' ? '06 12 34 56 78' : undefined} aria-invalid={Boolean(errors[f.name])} aria-describedby={errors[f.name] ? `${f.name}-error` : undefined} />
              {errors[f.name] && <span className="err" id={`${f.name}-error`}>{errors[f.name]}</span>}
            </label>
          ))}
          {problem && <p className="err" role="alert">{problem}</p>}
          <button className="btn" disabled={busy}>{busy ? 'Placing your order…' : `Place the order, ${mad(total)}`}</button>
        </form>
        <div className="card">
          {Object.entries(lines).map(([id, q]) => { const p = products.get(+id); return <div className="l" key={id}><span>{q} × {p?.name ?? 'No longer sold'}</span><span>{mad((p?.price ?? 0) * q)}</span></div>; })}
          <div className="disp">{mad(total)}</div>
          <p style={{ margin: '6px 0 16px' }}>Cash on delivery. This prototype doesn’t ship real products.</p>
          <button style={{ textDecoration: 'underline', minHeight: 44 }} onClick={open}>Change your bag</button>
        </div>
      </div>
    </>
  );
}
