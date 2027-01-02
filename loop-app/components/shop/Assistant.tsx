'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { mad } from '@/lib/shop/format';
import { lookFor } from '@/lib/shop/showcase';
import type { ShopProduct } from '@/lib/shop/catalog';
import { AddButton } from './Bag';

interface Reply { lang: 'ar' | 'fr' | 'en'; kind: 'products' | 'order' | 'none'; text: string; products: ShopProduct[] }
interface Turn { question: string; reply?: Reply; error?: string }

const EXAMPLES: [string, string, string][] = [
  ['الدارجة', 'ar', 'بشحال سماعات سوني؟'],
  ['Français', 'fr', 'Combien coûte le casque Sony ?'],
  ['English', 'en', 'How much is the PlayStation 5?'],
];

export default function Assistant() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [turns]);

  async function ask(question: string) {
    if (!question.trim() || busy) return;
    setBusy(true);
    setTurns((old) => [...old.slice(-5), { question }]);
    const finish = (patch: Partial<Turn>) => setTurns((old) => [...old.slice(0, -1), { question, ...patch }]);
    try {
      const r = await fetch('/api/assistant', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: question }) });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error?.message);
      finish({ reply: body });
      setText('');
    } catch (error) {
      finish({ error: (error instanceof Error && error.message) || 'No answer came back. Try again.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="ask" id="ask">
      <div className="in">
        <div>
          <h2>Ask in your own words</h2>
          <p>Write in Darija, French or English. Prices and stock come straight from the shop’s database.</p>
          <div className="lang">{EXAMPLES.map(([label, lang, q]) => <button key={lang} lang={lang} onClick={() => ask(q)}>{label}</button>)}</div>
          <form className="askf" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
            <label className="sr" htmlFor="question">Your question</label>
            <input id="question" dir="auto" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder="How much is the iPad?" />
            <button className="btn" disabled={busy || !text.trim()}>Ask</button>
          </form>
        </div>
        <div className="chat" ref={box} aria-live="polite" style={{ maxHeight: 560, overflowY: 'auto', alignContent: turns.length > 1 ? 'start' : 'end' }}>
          {!turns.length && <div className="msg it2">Ask for a price, a brand or a type of product.</div>}
          {turns.map((t, i) => (
            <div key={i} style={{ display: 'grid', gap: 14 }} dir={t.reply?.lang === 'ar' ? 'rtl' : 'ltr'} lang={t.reply?.lang}>
              <div className="msg me" dir="auto">{t.question}</div>
              <div className="msg it2">{t.error ?? t.reply?.text ?? '…'} {t.reply?.kind === 'order' && <Link href="/orders">Your order</Link>}</div>
              {t.reply?.products.map((p) => (
                <div className="prod" key={p.id}>
                  {lookFor(p.id, p.category).small && <img src={lookFor(p.id, p.category).small} data-fly={p.id} alt="" style={{ height: 56, borderRadius: lookFor(p.id, p.category).full ? 8 : 0 }} loading="lazy" />}
                  <div><Link href={`/products/${p.id}`}><bdi>{p.name}</bdi></Link><br /><bdi>{mad(p.price)}</bdi></div>
                  <AddButton id={p.id} stock={p.stock} name={p.name} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
