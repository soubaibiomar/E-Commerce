'use client';

import { useLayoutEffect, useRef } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { mad } from '@/lib/shop/format';

export default function SoundStory({ id, price }: { id: number; price: number }) {
  const root = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia(root);
    media.add('(prefers-reduced-motion:no-preference)', () => {
      const side = (share: number) => () => (window.innerWidth > 800 ? window.innerWidth * share : 0);
      gsap.set('.f1,.f2', { autoAlpha: 0, y: 50 });
      gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom bottom', scrub: 0.6, invalidateOnRefresh: true } })
        .fromTo('.can', { rotation: -14, scale: 0.9 }, { rotation: 0, scale: 1.12, x: side(-0.1), duration: 1 }, 0)
        .to('.f0', { autoAlpha: 0, y: -50, duration: 0.3 }, 0.35)
        .to('.f1', { autoAlpha: 1, y: 0, duration: 0.3 }, 0.7)
        .to('.can', { rotation: 13, scale: 1.22, x: side(0.13), duration: 1 }, 1.2)
        .to('.f1', { autoAlpha: 0, y: -50, duration: 0.3 }, 1.3)
        .to('.f2', { autoAlpha: 1, y: 0, duration: 0.3 }, 1.7)
        .to({}, { duration: 0.35 })
        .fromTo('.ar', { xPercent: 14 }, { xPercent: -14, duration: 2.35 }, 0);
    });
    return () => media.revert();
  }, []);
  return (
    <section className="sound" id="sound" ref={root}>
      <div className="stick">
        <div className="ar" lang="ar" aria-hidden="true">صوت</div>
        <img className="can" src="/showcase/cans.webp" alt="Black over-ear headphones" width={506} height={670} />
        <div className="fact f0"><h2>Close the door on the noise</h2><p>Sony WH-1000XM5, with eight microphones working on noise cancelling.</p></div>
        <div className="fact f1"><div className="disp">30 h</div><p>of battery with noise cancelling on. Three minutes of charge gives three hours.</p></div>
        <div className="fact f2"><div className="disp">250 g</div><p>Soft-fit leather and a stepless slider.</p><p><Link className="btn" href={`/products/${id}`}>See them, {mad(price)}</Link></p></div>
      </div>
    </section>
  );
}
