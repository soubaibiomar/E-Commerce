'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useBag } from './Bag';

export default function Nav() {
  const { count, open } = useBag();
  const path = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => {
    const check = () => setScrolled(window.scrollY > (path === '/' ? window.innerHeight * 0.85 : 40));
    check();
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, [path]);
  const overlay = path === '/';
  return (
    <header className={scrolled || menu || !overlay ? 'nav solid' : 'nav'} id="nav">
      <Link className="brand" href="/"><img src="/showcase/logo-s.webp" alt="" width={44} height={44} />ZeyTech</Link>
      <nav id="links" className={menu ? 'links open' : 'links'} aria-label="Main" onClick={() => setMenu(false)}>
        <a href="/#setup">Build a setup</a>
        <a href="/#catalogue">Catalogue</a>
        <a href="/#ask">Ask</a>
        <Link href="/orders">Your order</Link>
      </nav>
      <button className="menu" aria-expanded={menu} aria-controls="links" onClick={() => setMenu(!menu)}>{menu ? 'Close' : 'Menu'}</button>
      <button className="bagbtn" id="bag-button" onClick={open}>Bag {count}</button>
    </header>
  );
}
