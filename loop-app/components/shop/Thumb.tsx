import { lookFor } from '@/lib/shop/showcase';

/** The product photo on its colour, or its Arabic word when there is no photo. */
export function Thumb({ id, category, fly = true }: { id: number; category: number; fly?: boolean }) {
  const look = lookFor(id, category);
  return (
    <span className="th" aria-hidden="true" data-fly={fly ? id : undefined} style={{ background: look.color, color: look.light ? '#0a1530' : '#fff' }}>
      {look.small ? <img src={look.small} className={look.full ? 'full' : undefined} alt="" loading="lazy" /> : look.word}
    </span>
  );
}
