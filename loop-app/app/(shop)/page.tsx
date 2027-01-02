import Assistant from '@/components/shop/Assistant';
import Catalogue from '@/components/shop/Catalogue';
import HowItWorks from '@/components/shop/HowItWorks';
import SetupRing from '@/components/shop/SetupRing';
import SoundStory from '@/components/shop/SoundStory';
import Wall, { type WallItem } from '@/components/shop/Wall';
import { listProducts } from '@/lib/shop/catalog';
import { SHOWCASE, WALL_ORDER } from '@/lib/shop/showcase';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const products = await listProducts();
  const byId = new Map(products.map((p) => [p.id, p]));
  const wall: WallItem[] = WALL_ORDER.flatMap((id) => {
    const p = byId.get(id);
    if (!p) return [];
    const { title, ...look } = SHOWCASE[id];
    return [{ id, title, price: p.price, oldPrice: p.oldPrice, stock: p.stock, look }];
  });
  const headphones = byId.get(19);
  return (
    <>
      {wall.length > 0 && <Wall items={wall} />}
      {headphones && <SoundStory id={19} price={headphones.price} />}
      {wall.length > 0 && <SetupRing items={wall} />}
      <Catalogue products={products} />
      <HowItWorks />
      <Assistant />
    </>
  );
}
