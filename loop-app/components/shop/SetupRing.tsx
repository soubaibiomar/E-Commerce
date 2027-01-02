'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { mad } from '@/lib/shop/format';
import { EASE, MOTION, reducedMotion } from '@/lib/shop/motion';
import { useBag } from './Bag';
import type { WallItem } from './Wall';

/** Drag to turn. Each product's angle becomes a position, a size and a blur. */
export default function SetupRing({ items }: { items: WallItem[] }) {
  const { add } = useBag();
  const ring = useRef<HTMLDivElement>(null);
  const turn = useRef({ angle: 0 });
  const drag = useRef<{ x: number; angle: number; moved: number } | null>(null);
  const moved = useRef(0);
  const [front, setFront] = useState(0);
  const [chosen, setChosen] = useState<number[]>([]);
  const count = items.length;
  const slice = (Math.PI * 2) / count;
  const radius = () => Math.min(window.innerWidth * 0.36, 500);

  const place = useCallback(() => {
    const el = ring.current;
    if (!el) return;
    const rx = radius();
    const ry = el.clientHeight * 0.1;
    [...el.children].forEach((child, i) => {
      const angle = turn.current.angle + i * slice;
      const near = (Math.cos(angle) + 1) / 2;
      const style = (child as HTMLElement).style;
      style.transform = `translate(${Math.sin(angle) * rx}px,${(near - 0.5) * 2 * ry}px) scale(${0.32 + 0.68 * near * near})`;
      style.zIndex = String(Math.round(near * 100));
      style.opacity = String(0.3 + 0.7 * near);
      style.filter = near > 0.9 ? 'none' : `blur(${((1 - near) * 3).toFixed(1)}px)`;
    });
    setFront(((Math.round(-turn.current.angle / slice) % count) + count) % count);
  }, [count, slice]);

  const settle = useCallback((angle: number) => {
    gsap.to(turn.current, {
      angle: Math.round(angle / slice) * slice,
      duration: reducedMotion() ? 0 : MOTION.step,
      ease: EASE.move,
      onUpdate: place,
      onComplete: place,
      overwrite: true,
    });
  }, [place, slice]);
  const rotate = (by: number) => settle((Math.round(turn.current.angle / slice) - by) * slice);

  useEffect(() => {
    place();
    const state = turn.current;
    const move = (e: PointerEvent) => {
      if (!drag.current) return;
      moved.current = e.clientX - drag.current.x;
      state.angle = drag.current.angle + moved.current / radius();
      place();
    };
    const up = () => {
      if (!drag.current) return;
      drag.current = null;
      settle(state.angle);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('resize', place);
    return () => {
      gsap.killTweensOf(state);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('resize', place);
    };
  }, [place, settle]);

  const item = items[front];
  const inSetup = chosen.includes(item.id);
  const total = items.filter((p) => chosen.includes(p.id)).reduce((sum, p) => sum + p.price, 0);
  return (
    <section className="setup" id="setup">
      <div className="in top">
        <div><h2>Build a setup</h2><p>Drag the ring. Add what comes to the front, then send the whole set to your bag.</p></div>
        <div className="tot" aria-live="polite"><div className="disp">{mad(total)}</div><span>{chosen.length === 1 ? '1 product' : `${chosen.length} products`} in your setup</span></div>
      </div>
      <div
        className="orbit"
        ref={ring}
        onPointerDown={(e) => {
          gsap.killTweensOf(turn.current);
          moved.current = 0;
          drag.current = { x: e.clientX, angle: turn.current.angle, moved: 0 };
        }}
      >
        {items.map((p, i) => (
          <button
            key={p.id}
            // The two arrow buttons do the same from the keyboard, and these overlap at the back.
            tabIndex={-1}
            className={chosen.includes(p.id) ? 'in2' : undefined}
            aria-label={`Bring ${p.title} to the front`}
            onClick={() => {
              if (Math.abs(moved.current) > 8) return;
              let by = (i - front + count) % count;
              if (by > count / 2) by -= count;
              rotate(by);
            }}
          >
            <img src={p.look.image} data-fly={p.id} alt="" draggable={false} loading="lazy" />
          </button>
        ))}
      </div>
      <div className="in bar">
        <button className="round" onClick={() => rotate(-1)} aria-label="Turn left"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg></button>
        <div className="nm" aria-live="polite">{item.title}, {mad(item.price)}</div>
        <button className="round" onClick={() => rotate(1)} aria-label="Turn right"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg></button>
        <button className="btn" disabled={item.stock < 1} onClick={() => setChosen((old) => (inSetup ? old.filter((id) => id !== item.id) : [...old, item.id]))}>
          {item.stock < 1 ? 'Sold out' : inSetup ? 'Remove from setup' : 'Add to setup'}
        </button>
        <button className="btn" style={{ background: 'var(--gold)', color: 'var(--navy)' }} disabled={!chosen.length} onClick={(e) => add(chosen, e.currentTarget, e.detail === 0)}>Send set to bag</button>
      </div>
    </section>
  );
}
