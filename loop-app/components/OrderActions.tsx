'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

const LABELS: Record<string, string> = { confirmed: 'Confirm', shipped: 'Mark as shipped', cancelled: 'Cancel order' };

export default function OrderActions({ id, next }: { id: number; next: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [sure, setSure] = useState(false);
  async function move(status: string) {
    if (status === 'cancelled' && !sure) return setSure(true);
    setBusy(true);
    setProblem('');
    const r = await fetch(`/api/staff/orders/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status }) }).catch(() => null);
    if (r?.ok) router.refresh();
    else setProblem((await r?.json())?.error?.message ?? 'No connection. Try again.');
    setBusy(false);
    setSure(false);
  }
  return (
    <div className="mt-2 flex flex-wrap gap-2 md:justify-end">
      {next.map((s) => <button key={s} disabled={busy} onClick={() => move(s)} className="min-h-[44px] rounded-full border border-slate-500 px-4 hover:bg-slate-800 disabled:opacity-50">{s === 'cancelled' && sure ? 'Yes, cancel it' : LABELS[s]}</button>)}
      {problem && <p role="alert" className="w-full text-red-300">{problem}</p>}
    </div>
  );
}
