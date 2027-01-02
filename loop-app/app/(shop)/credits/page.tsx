import type { Metadata } from 'next';
import Link from 'next/link';
import { CREDITS } from '@/lib/shop/credits';

export const metadata: Metadata = { title: 'Photo credits' };
export default function CreditsPage() {
  return (
    <div className="page"><div className="in">
      <h1>Photo credits</h1>
      <p className="lead">These photos were made by other people and shared on Wikimedia Commons. Our changed versions keep the licence of the original. The photographers do not endorse this shop.</p>
      <ul className="credits">
        {CREDITS.map((c) => (
          <li key={c.image}>
            <Link href={`/products/${c.product}`}><img src={c.image.replace('.webp', '-s.webp')} alt={`Product page: ${c.title}`} /></Link>
            <div>
              <h2><a href={c.source}>{c.title}</a></h2>
              <p>By {c.author}. Licence: <a href={c.licenceUrl}>{c.licence}</a>. {c.changes}</p>
            </div>
          </li>
        ))}
      </ul>
    </div></div>
  );
}
