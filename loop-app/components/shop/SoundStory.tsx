'use client';

import { useLayoutEffect, useRef } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { mad } from '@/lib/shop/format';

const SCENE = '(min-width:801px) and (prefers-reduced-motion:no-preference)';

/** One sticky scene on large screens. On phones, and with reduced motion, it is a normal section. */
export default function SoundStory({ id, price }: { id: number; price: number }) {
  const root = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    let gone = false;
    const media = gsap.matchMedia(root);
    // Loaded only where the scene runs, so phones never download it.
    const query = window.matchMedia(SCENE);
    const load = () => {
      if (!query.matches) return;
      query.removeEventListener('change', load);
      import('gsap/ScrollTrigger').then(({ ScrollTrigger }) => {
        if (gone) return;
        gsap.registerPlugin(ScrollTrigger);
        media.add(SCENE, () => {
          const side = (share: number) => () => window.innerWidth * share;
          gsap.set('.f1,.f2', { autoAlpha: 0, y: 30 });
          // scrub: true follows the scrollbar exactly, without a delay of its own.
          gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true } })
            .fromTo('.can', { rotation: -14, scale: 0.9 }, { rotation: 0, scale: 1.12, x: side(-0.1), duration: 1 }, 0)
            .to('.f0', { autoAlpha: 0, y: -30, duration: 0.2 }, 0.35)
            .to('.f1', { autoAlpha: 1, y: 0, duration: 0.2 }, 0.55)
            .to('.can', { rotation: 13, scale: 1.2, x: side(0.13), duration: 0.8 }, 1)
            .to('.f1', { autoAlpha: 0, y: -30, duration: 0.2 }, 1.1)
            .to('.f2', { autoAlpha: 1, y: 0, duration: 0.2 }, 1.3)
            .to({}, { duration: 0.3 })
            .fromTo('.ar', { xPercent: 12 }, { xPercent: -12, duration: 2.1 }, 0);
        });
      });
    };
    query.addEventListener('change', load);
    load();
    return () => {
      gone = true;
      query.removeEventListener('change', load);
      media.revert();
    };
  }, []);
  return (
    <section className="sound" id="sound" ref={root} aria-label="Sony WH-1000XM5">
      <div className="stick">
        <div className="ar" lang="ar" aria-hidden="true">صوت</div>
        <a className="skipstory" href="#setup">Skip</a>
        <div className="fact f0"><h2>Close the door on the noise</h2><p>Sony WH-1000XM5, with eight microphones working on noise cancelling.</p></div>
        <img className="can" src="/showcase/cans.webp" alt="Black over-ear headphones" width={506} height={670} loading="lazy" />
        <div className="fact f1"><div className="disp">30 h</div><p>of battery with noise cancelling on. Three minutes of charge gives three hours.</p></div>
        <div className="fact f2"><div className="disp">250 g</div><p>Soft-fit leather and a stepless slider.</p><p><Link className="btn" href={`/products/${id}`}>See them, {mad(price)}</Link></p></div>
      </div>
    </section>
  );
}
