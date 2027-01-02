'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { arrival, feeText, TERMS, zoneForCity } from '@/lib/shop/delivery';
import { mad } from '@/lib/shop/format';
import { useBag } from './Bag';

const FIELDS = [
  { name: 'name', label: 'Full name', autoComplete: 'name', type: 'text' },
  { name: 'phone', label: 'Phone', autoComplete: 'tel', type: 'tel' },
  { name: 'city', label: 'City', autoComplete: 'address-level2', type: 'text' },
  { name: 'address', label: 'Delivery address', autoComplete: 'street-address', type: 'text' },
] as const;

export default function CheckoutForm() {
  const { lines, products, count, subtotal, zone: chosen, ready, clear, refresh, open } = useBag();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ orderNumber: string; total: number; deliveryFee: number; arrival: string } | null>(null);
  const [city, setCity] = useState('');
  // The server's answer wins if this page was open while the terms changed.
  const [corrected, setCorrected] = useState<number | null>(null);
  const zone = city.trim() ? zoneForCity(city) : chosen;
  const fee = corrected ?? zone.fee;
  const total = subtotal + fee;
  // One key per bag: sending the same bag twice can never create two orders.
  const attempt = useRef({ bag: '', key: '' });

  if (done) {
    return (
      <div className="two" style={{ marginTop: 0 }}>
        <div><h1>Your order is in</h1><p style={{ margin: '16px 0 24px', maxWidth: '44ch' }}>Keep this number. With your phone number, it lets you follow the order.</p><Link className="btn" href="/orders">Follow this order</Link></div>
        <div className="card" role="status"><span>Order number</span><div className="disp" style={{ marginTop: 4 }}>{done.orderNumber}</div><div className="l" style={{ marginTop: 20 }}><span>Delivery</span><span>{feeText(done.deliveryFee)}</span></div><div className="l"><span>Estimated arrival</span><span>{done.arrival}</span></div><div className="l"><span>To pay on delivery</span><span>{mad(done.total)}</span></div></div>
      </div>
    );
  }
  if (!ready) return <><h1>Your order</h1><p>Loading your bag…</p></>;
  if (!count) return <><h1>Your bag is empty</h1><p style={{ margin: '16px 0 24px' }}>Add something first, then come back here.</p><Link className="btn" href="/#catalogue">Open the catalogue</Link></>;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const typed = (form.elements.namedItem('city') as HTMLInputElement).value;
    // Pressing Enter in the city field can skip the update, so the new fee is shown before anything is sent.
    if (typed.trim() && zoneForCity(typed).fee !== zone.fee) {
      setCity(typed);
      setCorrected(null);
      setProblem(`Delivery to ${typed.trim()} costs ${feeText(zoneForCity(typed).fee)}. Check the new total, then order.`);
      return;
    }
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
          deliveryFee: fee,
          idempotencyKey: attempt.current.key,
          items: Object.entries(lines).map(([id, quantity]) => ({ id: Number(id), quantity })),
        }),
      });
      const body = await r.json();
      if (r.ok) {
        setDone({ ...body, arrival: arrival(zone) });
        clear();
        window.scrollTo(0, 0);
        return;
      }
      if (typeof body.error?.deliveryFee === 'number') setCorrected(body.error.deliveryFee);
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
              <input name={f.name} type={f.type} onChange={f.name === 'city' ? (e) => { if (e.target.value.trim() && zoneForCity(e.target.value) !== TERMS.zones[TERMS.zones.length - 1]) { setCity(e.target.value); setCorrected(null); } } : undefined} onBlur={f.name === 'city' ? (e) => { setCity(e.target.value); setCorrected(null); } : undefined} autoComplete={f.autoComplete} placeholder={f.name === 'phone' ? '06 12 34 56 78' : undefined} aria-invalid={Boolean(errors[f.name])} aria-describedby={errors[f.name] ? `${f.name}-error` : undefined} />
              {errors[f.name] && <span className="err" id={`${f.name}-error`}>{errors[f.name]}</span>}
            </label>
          ))}
          {problem && <p className="err" role="alert">{problem}</p>}
          <button className="btn" disabled={busy}>{busy ? 'Placing your order…' : `Place the order, ${mad(total)}`}</button>
        </form>
        <div className="card">
          {Object.entries(lines).map(([id, q]) => { const p = products.get(+id); return <div className="l" key={id}><span>{q} × {p?.name ?? 'No longer sold'}</span><span>{mad((p?.price ?? 0) * q)}</span></div>; })}
          <div className="l"><span>Delivery, {zone.label}<br /><small>Estimated {arrival(zone)}</small></span><span>{feeText(fee)}</span></div>
          <div className="disp" aria-live="polite">{mad(total)}</div>
          <p style={{ margin: '6px 0 16px' }}>Cash on delivery. This prototype doesn’t ship real products.{TERMS.demo && ' Delivery terms are sample content.'}</p>
          <button style={{ textDecoration: 'underline', minHeight: 44 }} onClick={open}>Change your bag</button>
        </div>
      </div>
    </>
  );
}
