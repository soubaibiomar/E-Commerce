import Link from 'next/link';

export default function NotFound() {
  return <div className="page"><div className="in"><h1>This shelf is empty</h1><p style={{ margin: '16px 0 24px' }}>The page or product doesn’t exist any more.</p><Link className="btn" href="/#catalogue">Open the catalogue</Link></div></div>;
}
