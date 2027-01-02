'use client';

import { useState } from 'react';
import { mad } from '@/lib/shop/format';

interface Found { orderNumber: string; date: string; status: string; total: number; deliveryFee: number; city: string | null; trackingNumber: string | null; items: { name: string; quantity: number; unitPrice: number }[] }
const STEPS = [['pending', 'Order received'], ['confirmed', 'Confirmed by the shop'], ['shipped', 'On its way']] as const;
const ENDED: Record<string, string> = { cancelled: 'This order was cancelled.', refunded: 'This order was refunded.', pending_refund: 'A refund is being prepared.' };

export default function OrderLookup() {
  const [order, setOrder] = useState<Found | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const reached = order ? STEPS.findIndex(([s]) => s === (order.status === 'partially_shipped' ? 'shipped' : order.status)) : -1;
  return (
    <div className="two">
      <form className="form" noValidate onSubmit={async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        setBusy(true);
        setProblem('');
        setOrder(null);
        try {
          const r = await fetch('/api/orders/lookup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
          const body = await r.json();
          if (r.ok) setOrder(body);
          else setProblem(body.error?.message ?? 'Try again.');
        } catch {
          setProblem('No connection. Try again.');
        } finally {
          setBusy(false);
        }
      }}>
        <label>Order number<input name="orderNumber" placeholder="ZT-" autoCapitalize="characters" spellCheck={false} autoComplete="off" /></label>
        <label>Phone used to order<input name="phone" type="tel" autoComplete="tel" placeholder="06 12 34 56 78" /></label>
        {problem && <p className="err" role="alert">{problem}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Looking…' : 'Find my order'}</button>
      </form>
      {order && (
        <div className="card" role="status">
          <div className="disp" style={{ marginTop: 0 }}>{order.orderNumber}</div>
          <p>{new Date(order.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}{order.city && `, ${order.city}`}</p>
          {ENDED[order.status] ? <p style={{ marginTop: 16 }}>{ENDED[order.status]}</p> : <ol className="steps">{STEPS.map(([key, label], i) => <li key={key} className={i <= reached ? 'done' : undefined} aria-current={i === reached ? 'step' : undefined}>{label}</li>)}</ol>}
          {order.trackingNumber && <p style={{ marginTop: 16 }}>Tracking number: {order.trackingNumber}</p>}
          <div style={{ marginTop: 20 }}>{order.items.map((i) => <div className="l" key={i.name}><span>{i.quantity} × {i.name}</span><span>{mad(i.unitPrice * i.quantity)}</span></div>)}{order.deliveryFee > 0 && <div className="l"><span>Delivery</span><span>{mad(order.deliveryFee)}</span></div>}</div>
          <div className="disp">{mad(order.total)}</div>
        </div>
      )}
    </div>
  );
}
