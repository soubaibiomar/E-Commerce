'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="page"><div className="in"><h1>The shop didn’t load</h1><p style={{ margin: '16px 0 24px' }}>Your bag is safe. Try again in a moment.</p><button className="btn" onClick={reset}>Try again</button></div></div>;
}
