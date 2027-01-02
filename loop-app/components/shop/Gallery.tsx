'use client';

import { useState } from 'react';
import Link from 'next/link';
import { creditFor } from '@/lib/shop/credits';
import type { Look } from '@/lib/shop/showcase';
import type { Size } from '@/lib/shop/sheet';
import ScaleDrawing from './ScaleDrawing';
import { Thumb } from './Thumb';

/** Photo with labels, a close-up of the same photo, and the size drawing. */
export default function Gallery({ id, category, name, look, size }: { id: number; category: number; name: string; look: Look; size: Size | null }) {
  const [view, setView] = useState(look.image || !size ? 'photo' : 'size');
  const [spot, setSpot] = useState(-1);
  const spots = look.spots ?? [];
  const near = look.image && spots[0];
  const views = [
    ...(look.image ? [['photo', 'Photo'] as const] : []),
    ...(look.more ? [['more', look.more.label] as const] : []),
    ...(near ? [['close', 'Close-up'] as const] : []),
    ...(size ? [['size', 'Size'] as const] : []),
  ];
  const second = view === 'more' ? look.more : undefined;
  const note = second ? second.note : view === 'photo' ? look.note : undefined;
  const credit = creditFor(second ? second.image : view === 'photo' ? look.image : undefined);
  return (
    <div className="gal" style={{ background: `radial-gradient(circle at 50% 46%,color-mix(in srgb,${look.color},#fff 22%),${look.color} 56%,color-mix(in srgb,${look.color},#0a1530 30%))`, color: look.light ? '#0a1530' : '#fff' }}>
      <div className={view === 'size' ? 'wd faint' : 'wd'} lang="ar" aria-hidden="true">{look.word}</div>
      <div className="stage">
        {view === 'photo' && look.image && look.size && (
          <div className={look.full ? 'shot full' : 'shot'} style={{ aspectRatio: `${look.size[0]}/${look.size[1]}`, '--r': look.size[0] / look.size[1] } as React.CSSProperties}>
            <img src={look.image} data-fly={id} alt={name} width={look.size[0]} height={look.size[1]} fetchPriority="high" />
            {spots.map((s, i) => (
              <button key={s.label} className="spot" style={{ left: `${s.x}%`, top: `${s.y}%` }} aria-expanded={spot === i} aria-controls="spot-text" onClick={() => setSpot(spot === i ? -1 : i)}>{s.label}</button>
            ))}
          </div>
        )}
        {second && (
          <div className="shot full" style={{ aspectRatio: `${second.size[0]}/${second.size[1]}`, '--r': second.size[0] / second.size[1] } as React.CSSProperties}>
            <img src={second.image} data-fly={id} alt={`${name}, ${second.label.toLowerCase()}`} width={second.size[0]} height={second.size[1]} />
          </div>
        )}
        {view === 'close' && near && (
          <div className="close" role="img" aria-label={`Close-up of the ${name}`} data-fly={id} style={{ backgroundImage: `url(${look.image})`, backgroundPosition: `${near.x}% ${near.y}%` }} />
        )}
        {view === 'size' && size && <ScaleDrawing name={name} size={size} />}
        {!look.image && <p className="soon"><Thumb id={id} category={category} />Photo coming soon</p>}
        {(note || credit) && (
          <p className="phnote">
            {note} {credit && <span>Photo: {credit.author}, <Link href="/credits">{credit.licence}</Link></span>}
          </p>
        )}
      </div>
      {spots.length > 0 && <p id="spot-text" className="spottext" role="status">{view !== 'photo' ? '' : spot < 0 ? 'Press a label to read more.' : spots[spot].text}</p>}
      {views.length > 1 && (
        <div className="thumbs" role="group" aria-label="Product views">
          {views.map(([key, label]) => (
            <button key={key} aria-pressed={view === key} onClick={() => setView(key)}>
              {key === 'photo' && <img src={look.small} alt="" />}
              {key === 'more' && <img src={look.more!.small} alt="" />}
              {key === 'close' && near && <i style={{ backgroundImage: `url(${look.small})`, backgroundPosition: `${near.x}% ${near.y}%` }} />}
              {key === 'size' && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V4M4 20h16M8 4v3M8 20v-3M12 20v-5M16 20v-3M20 20v-5M4 8h3M4 12h5M4 16h3" /></svg>}
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
