import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/anybody/standard.css';
import '@fontsource-variable/instrument-sans/index.css';
import '@fontsource-variable/reem-kufi/index.css';
import './shop.css';
import { BagProvider } from '@/components/shop/Bag';
import Nav from '@/components/shop/Nav';
import { TERMS } from '@/lib/shop/delivery';
import { motionVars } from '@/lib/shop/motion';

export const metadata: Metadata = {
  title: { default: 'ZeyTech | Electronics in Casablanca', template: '%s | ZeyTech' },
  description: 'Laptops, phones, audio, wearables and gaming, priced in dirhams. A prototype shop with a fictional brand.',
  icons: '/showcase/logo.webp',
};
export const viewport: Viewport = { themeColor: '#0a1530' };

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" style={motionVars}>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <BagProvider>
          <Nav />
          <main id="main">{children}</main>
        </BagProvider>
        <footer>
          <div className="in">
            <div>
              <img src="/showcase/logo.webp" alt="ZeyTech star logo" width={120} height={120} />
              <div className="disp" style={{ fontSize: 32 }}>ZeyTech</div>
              <p>Electronics, Casablanca. Prototype with a fictional brand.</p>
            </div>
            <nav aria-label="Footer">
              <a href="/#setup">Build a setup</a>
              <a href="/#catalogue">Catalogue</a>
              <a href="/orders">Follow an order</a>
              <a href={`mailto:${TERMS.email}`}>Contact</a>
              <a href="/credits">Photo credits</a>
              <a href="/staff/login">Staff</a>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
