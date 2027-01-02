'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { mad } from '@/lib/shop/format';
import { EASE, MOTION, reducedMotion as reduced } from '@/lib/shop/motion';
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
const to = (target: gsap.TweenTarget, vars: gsap.TweenVars) =>
  gsap.to(target, { overwrite: true, ...vars, ...(reduced() ? { duration: 0 } : {}) });

/** How wide a photo is on the closed wall: about 225 pixels high on a large screen, 125 on a phone. */
const restSize = ({ size }: Look) => {
  if (!size) return undefined;
  const width = (height: number, limit: number) => Math.min(limit, Math.round((height * size[0]) / size[1]));
  return `(min-width:801px) ${width(225, 340)}px, ${width(125, 150)}px`;
};

/** One camera move: the whole wall scales and slides until the chosen product fills the stage. */
export default function Wall({ items }: { items: WallItem[] }) {
  const root = useRef<HTMLElement>(null);
  const wall = useRef<HTMLDivElement>(null);
  const tints = useRef<(HTMLDivElement | null)[]>([]);
  const layer = useRef(0);
  const last = useRef(-1);
  const nextButton = useRef<HTMLButtonElement>(null);
  // Products already opened keep their large photo, so going back decodes nothing.
  const opened = useRef(new Set<number>());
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
    opened.current.add(index);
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
      to(buttons, { autoAlpha: 1, duration: MOTION.zoom });
      to(wall.current, { scale: 1, x: 0, y: 0, duration: MOTION.zoom, ease: EASE.move });
      to(tints.current, { clipPath: 'circle(0% at 47% 55%)', duration: MOTION.zoom, ease: EASE.move });
      to(word, { opacity: 0, duration: MOTION.feedback });
      to(stage.querySelector('.panel'), { autoAlpha: 0, duration: MOTION.feedback });
      to(stage.querySelector('.intro'), { autoAlpha: 1, duration: MOTION.zoom });
      stage.style.color = '#fff';
      if (nav) nav.style.color = '';
      buttons[previous]?.focus({ preventScroll: true });
      return;
    }

    const look = items[current].look;
    const duration = previous < 0 ? MOTION.zoom : MOTION.step;
    const perRow = window.innerWidth > NARROW ? 3 : 2;
    buttons.forEach((button, i) =>
      to(button, { autoAlpha: Math.floor(i / perRow) === Math.floor(current / perRow) ? 1 : 0, duration: MOTION.panel }));
    to(wall.current, { ...camera(current), duration, ease: EASE.move });

    const under = tints.current[layer.current]!;
    layer.current = 1 - layer.current;
    const over = tints.current[layer.current]!;
    under.style.zIndex = '-3';
    over.style.zIndex = '-2';
    over.style.background = `radial-gradient(circle at 47% 48%,color-mix(in srgb,${look.color},#fff 22%),${look.color} 46%,color-mix(in srgb,${look.color},#0a1530 30%))`;
    gsap.killTweensOf(over);
    gsap.set(over, { clipPath: 'circle(0% at 47% 55%)' });
    to(over, { clipPath: 'circle(120% at 47% 55%)', duration, ease: EASE.move });

    const ink = look.light ? '#0a1530' : '#ffffff';
    stage.style.color = ink;
    if (nav) nav.style.color = ink;
    gsap.killTweensOf(word);
    gsap.set(word, { opacity: 0, xPercent: reduced() ? 0 : 9 });
    to(word, { opacity: 0.2, xPercent: 0, duration, ease: EASE.move });
    to(stage.querySelector('.intro'), { autoAlpha: 0, duration: MOTION.tap });
    // The panel, its price and its button are complete in the first frame. Only the name slides.
    const panel = stage.querySelector('.panel');
    gsap.killTweensOf(panel);
    gsap.set(panel, { autoAlpha: 1 });
    if (!reduced()) gsap.fromTo(copy, { y: 14 }, { y: 0, duration: MOTION.panel, ease: EASE.move, overwrite: true });
    if (previous < 0) {
      nextButton.current?.focus({ preventScroll: true });
    }
  }, [current, camera, items]);

  useEffect(() => {
    const onResize = () => last.current >= 0 && gsap.set(wall.current, camera(last.current));
    const onKey = (e: KeyboardEvent) => {
      if (last.current < 0 || window.scrollY > window.innerHeight * 0.6 || document.querySelector('dialog[open]')) return;
      if ((e.target as HTMLElement).closest('input,select,textarea,.added')) return;
      if (e.key === 'Escape') setCurrent(-1);
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);
    return () => {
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
      <div className={current < 0 ? 'wall' : 'wall near'} ref={wall}>
        {items.map((p, i) => (
          <button key={p.id} className={i === current ? 'it on' : 'it'} tabIndex={current < 0 ? 0 : -1} aria-label={`${p.title} ${mad(p.price)}`} onClick={() => i !== current && go(i)}>
            {/* The browser takes the large photo only when it fills the stage. */}
            <img
              srcSet={p.look.size && `${p.look.small} ${Math.round(p.look.size[0] * (p.look.size[0] > 900 ? 230 / 452 : 330 / p.look.size[1]))}w, ${p.look.image} ${p.look.size[0]}w`}
              sizes={opened.current.has(i) ? '60vw' : restSize(p.look)}
              src={p.look.image}
              data-fly={p.id}
              alt=""
              draggable={false}
            />
            <span className="tag">{p.title}{' '}<b>{mad(p.price)}</b></span>
          </button>
        ))}
      </div>
      <div className="intro">
        <h1>Take one off the shelf</h1>
        <div>
          <p>Pick a product to step closer. Order in dirhams and pay on delivery.</p>
          <a className="btn gold" href="#catalogue">See all products</a>
        </div>
      </div>
      {item && (
        <div className="panel">
          <div className="pn" aria-live="polite">
            <h2 data-copy>{item.title}</h2>
            <p data-copy>{item.look.line}</p>
          </div>
          <div className="buy">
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
