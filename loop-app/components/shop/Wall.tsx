'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { mad } from '@/lib/shop/format';
import type { Look } from '@/lib/shop/showcase';
import { AddButton } from './Bag';

export interface WallItem {
  id: number;
  title: string;
  price: number;
  oldPrice: number | null;
  stock: number;
  look: Look;
}

const NARROW = 800;
const reduced = () => window.matchMedia('(prefers-reduced-motion:reduce)').matches;
const to = (target: gsap.TweenTarget, vars: gsap.TweenVars) =>
  gsap.to(target, reduced() ? { ...vars, duration: 0, delay: 0, stagger: 0 } : vars);

/** One camera move: the whole wall scales and slides until the chosen product fills the stage. */
export default function Wall({ items }: { items: WallItem[] }) {
  const root = useRef<HTMLElement>(null);
  const wall = useRef<HTMLDivElement>(null);
  const tints = useRef<(HTMLDivElement | null)[]>([]);
  const layer = useRef(0);
  const last = useRef(-1);
  const nextButton = useRef<HTMLButtonElement>(null);
  const swipe = useRef<number | null>(null);
  const [current, setCurrent] = useState(-1);
  const [shown, setShown] = useState(0);
  const item = items[shown];

  const camera = useCallback((index: number) => {
    const stage = root.current!;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const narrow = width <= NARROW;
    const button = wall.current!.children[index] as HTMLElement;
    const image = button.firstElementChild as HTMLElement;
    const x = button.offsetLeft + image.offsetLeft + image.offsetWidth / 2;
    const y = button.offsetTop + image.offsetTop + image.offsetHeight / 2;
    const scale = Math.min(
      (height * (narrow ? 0.34 : 0.6)) / image.offsetHeight,
      (width * (narrow ? 0.72 : 0.44)) / image.offsetWidth,
    );
    return { scale, x: width * (narrow ? 0.5 : 0.47) - scale * x, y: height * (narrow ? 0.38 : 0.53) - scale * y };
  }, []);

  const go = useCallback((index: number) => {
    setShown(index);
    setCurrent(index);
  }, []);
  const step = useCallback((by: number) => {
    if (last.current >= 0) go((last.current + by + items.length) % items.length);
  }, [go, items.length]);

  useLayoutEffect(() => {
    const previous = last.current;
    last.current = current;
    if (current === previous) return;
    const stage = root.current!;
    const nav = document.getElementById('nav');
    const buttons = [...wall.current!.children] as HTMLElement[];
    const word = stage.querySelector('.word');
    const copy = stage.querySelectorAll('[data-copy]');

    if (current < 0) {
      to(buttons, { autoAlpha: 1, duration: 0.5, delay: 0.3 });
      to(wall.current, { scale: 1, x: 0, y: 0, duration: 1, ease: 'power3.inOut', overwrite: true });
      to(tints.current, { clipPath: 'circle(0% at 47% 55%)', duration: 0.8, ease: 'power2.inOut', overwrite: true });
      to(word, { opacity: 0, duration: 0.3, overwrite: true });
      to('.panel', { autoAlpha: 0, duration: 0.25, overwrite: true });
      to('.intro', { autoAlpha: 1, duration: 0.5, delay: 0.5 });
      stage.style.color = '#fff';
      if (nav) nav.style.color = '';
      buttons[previous]?.focus({ preventScroll: true });
      return;
    }

    const look = items[current].look;
    const perRow = window.innerWidth > NARROW ? 3 : 2;
    buttons.forEach((button, i) =>
      to(button, { autoAlpha: Math.floor(i / perRow) === Math.floor(current / perRow) ? 1 : 0, duration: 0.4, overwrite: true }));
    to(wall.current, { ...camera(current), duration: previous < 0 ? 1.15 : 0.95, ease: 'power3.inOut', overwrite: true });

    const under = tints.current[layer.current]!;
    layer.current = 1 - layer.current;
    const over = tints.current[layer.current]!;
    under.style.zIndex = '-3';
    over.style.zIndex = '-2';
    over.style.background = `radial-gradient(circle at 47% 48%,color-mix(in srgb,${look.color},#fff 22%),${look.color} 46%,color-mix(in srgb,${look.color},#0a1530 30%))`;
    gsap.killTweensOf(over);
    gsap.set(over, { clipPath: 'circle(0% at 47% 55%)' });
    to(over, { clipPath: 'circle(120% at 47% 55%)', duration: 1, delay: 0.12, ease: 'power2.inOut' });

    const ink = look.light ? '#0a1530' : '#ffffff';
    stage.style.color = ink;
    if (nav) nav.style.color = ink;
    gsap.killTweensOf(word);
    gsap.set(word, { opacity: 0, xPercent: reduced() ? 0 : 9 });
    to(word, { opacity: 0.2, xPercent: 0, duration: 1.1, delay: 0.3, ease: 'power3.out' });
    to('.intro', { autoAlpha: 0, duration: 0.25, overwrite: true });
    to('.panel', { autoAlpha: 1, duration: 0.4, delay: previous < 0 ? 0.45 : 0, overwrite: true });
    if (!reduced()) gsap.fromTo(copy, { y: 34, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, delay: 0.35, stagger: 0.07, ease: 'power3.out', overwrite: true });
    if (previous < 0) {
      gsap.set('.panel', { visibility: 'visible' });
      nextButton.current?.focus({ preventScroll: true });
    }
  }, [current, camera, items]);

  useEffect(() => {
    const onResize = () => last.current >= 0 && gsap.set(wall.current, camera(last.current));
    const onKey = (e: KeyboardEvent) => {
      if (last.current < 0 || window.scrollY > window.innerHeight * 0.6 || document.querySelector('dialog[open]')) return;
      if ((e.target as HTMLElement).closest('input,select,textarea')) return;
      if (e.key === 'Escape') setCurrent(-1);
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);
    const images = wall.current!.querySelectorAll('img');
    const intro = reduced() ? null : gsap.from(images, { y: -46, opacity: 0, duration: 0.8, stagger: 0.07, ease: 'power3.out', clearProps: 'all' });
    return () => {
      intro?.revert();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
      const nav = document.getElementById('nav');
      if (nav) nav.style.color = '';
    };
  }, [camera, step]);

  return (
    <section
      className="hero"
      id="top"
      ref={root}
      aria-label="Product wall"
      onPointerDown={(e) => { swipe.current = e.clientX; }}
      onPointerUp={(e) => {
        const distance = swipe.current === null ? 0 : e.clientX - swipe.current;
        swipe.current = null;
        if (Math.abs(distance) > 60) step(distance < 0 ? 1 : -1);
      }}
    >
      <div className="plaster" />
      {[0, 1].map((i) => <div key={i} className="tint" ref={(el) => { tints.current[i] = el; }} />)}
      <div className="word" lang="ar" aria-hidden="true">{item?.look.word}</div>
      <div className="wall" ref={wall}>
        {items.map((p, i) => (
          <button key={p.id} className={i === current ? 'it on' : 'it'} tabIndex={current < 0 ? 0 : -1} aria-label={`${p.title}, ${mad(p.price)}`} onClick={() => i !== current && go(i)}>
            <img src={p.look.image} alt="" draggable={false} />
          </button>
        ))}
      </div>
      <div className="intro">
        <h1>Take one off the shelf</h1>
        <p>Pick a product to step closer. Order in dirhams and pay on delivery.</p>
      </div>
      {item && (
        <div className="panel">
          <div className="pn" aria-live="polite">
            <h2 data-copy>{item.title}</h2>
            <p data-copy>{item.look.line}</p>
          </div>
          <div className="buy" data-copy>
            <div className="disp">{mad(item.price)}</div>
            {item.oldPrice && <s>{mad(item.oldPrice)}</s>}
            <dl>{item.look.facts?.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            <AddButton id={item.id} stock={item.stock} name={item.title} />
            <Link className="more2" href={`/products/${item.id}`}>Full details</Link>
          </div>
          <div className="ctl">
            <button className="back" onClick={() => setCurrent(-1)}>Back to the wall</button>
            <button className="round" onClick={() => step(-1)} aria-label="Previous product"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg></button>
            <button className="round" ref={nextButton} onClick={() => step(1)} aria-label="Next product"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg></button>
            <span className="cnt">{shown + 1} of {items.length}</span>
          </div>
        </div>
      )}
    </section>
  );
}
