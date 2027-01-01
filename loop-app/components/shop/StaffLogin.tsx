'use client';

import { useState } from 'react';

export default function StaffLogin() {
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="form" style={{ marginTop: 32 }} onSubmit={async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.currentTarget));
      setBusy(true);
      setProblem('');
      try {
        const r = await fetch('/api/staff/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
        if (r.ok) return window.location.assign('/admin/orders');
        setProblem((await r.json()).error?.message ?? 'Try again.');
      } catch {
        setProblem('No connection. Try again.');
      }
      setBusy(false);
    }}>
      <label>Email<input name="email" type="email" autoComplete="username" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      {problem && <p className="err" role="alert">{problem}</p>}
      <button className="btn" disabled={busy}>Sign in</button>
    </form>
  );
}
