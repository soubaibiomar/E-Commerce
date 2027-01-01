/** Presentation only: names, prices and stock always come from the database. */
export interface Look {
  image?: string;
  color: string;
  light: boolean;
  word: string;
  line?: string;
  facts?: [string, string][];
}

export const SHOWCASE: Record<number, Look & { title: string }> = {
  10: { title: 'iPhone 16 Pro Max', image: '/showcase/phone.webp', color: '#c9974c', light: true, word: 'هاتف', line: 'A 6.9-inch display that stays on, in desert titanium.', facts: [['Storage', '512 GB'], ['Battery', 'Up to 33 h of video'], ['Weight', '227 g']] },
  43: { title: 'Apple Watch Ultra 2', image: '/showcase/watch.webp', color: '#0b7285', light: false, word: 'ساعة', line: 'Titanium, sapphire crystal, and made to go under water.', facts: [['Case', '49 mm titanium'], ['Water', '100 m resistance'], ['Weight', '61.4 g']] },
  1: { title: 'MacBook Pro 16"', image: '/showcase/laptop.webp', color: '#9c2f4c', light: false, word: 'حاسوب', line: 'M3 Max power for 3D, code and long edits.', facts: [['Chip', 'M3 Max, 40-core GPU'], ['Memory', '36 GB'], ['Battery', 'Up to 22 h of video']] },
  19: { title: 'Sony WH-1000XM5', image: '/showcase/cans.webp', color: '#c5ccd9', light: true, word: 'صوت', line: 'Noise cancelling from eight microphones.', facts: [['Battery', '30 h, cancelling on'], ['Bluetooth', '5.2 with LDAC'], ['Weight', '250 g']] },
  35: { title: 'PlayStation 5 Pro', image: '/showcase/console.webp', color: '#1f4fd1', light: false, word: 'لعب', line: 'Up to 120 frames a second in 4K.', facts: [['Storage', '2 TB'], ['Output', '4K at 120 fps, 8K'], ['Wireless', 'Wi-Fi 7']] },
  12: { title: 'Galaxy S25 Ultra', image: '/showcase/ultra.webp', color: '#e5672b', light: true, word: 'صورة', line: 'A 200 MP camera and a pen in the same body.', facts: [['Screen', '6.9 inches'], ['Main camera', '200 MP'], ['Weight', '218 g']] },
};

const BY_CATEGORY: Record<number, Look> = {
  1: { color: '#9c2f4c', light: false, word: 'حاسوب' },
  2: { color: '#e5672b', light: true, word: 'هاتف' },
  3: { color: '#c5ccd9', light: true, word: 'صوت' },
  4: { color: '#0b7285', light: false, word: 'ذكي' },
  5: { color: '#1f4fd1', light: false, word: 'لعب' },
  6: { color: '#c9974c', light: true, word: 'مكتب' },
};

export const lookFor = (id: number, category: number): Look =>
  SHOWCASE[id] ?? BY_CATEGORY[category] ?? BY_CATEGORY[6];

export const WALL_ORDER = [10, 43, 1, 19, 35, 12];

export const CATEGORY_LABELS: Record<number, string> = {
  1: 'Laptops', 2: 'Phones & tablets', 3: 'Audio', 4: 'Wearables & home', 5: 'Gaming', 6: 'Accessories',
};
