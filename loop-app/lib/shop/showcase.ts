export interface Spot { x: number; y: number; label: string; text: string }

/** Presentation only: names, prices and stock always come from the database. */
export interface Look {
  image?: string;
  /** The same photo for thumbnails and the closed wall. */
  small?: string;
  /** Pixels of `image`, so the page can reserve its place. */
  size?: [number, number];
  /** The photo keeps its own background, so it fills its frame. */
  full?: boolean;
  /** What differs between the photo and the product sold. */
  note?: string;
  /** A second photo of the product. */
  more?: { image: string; small: string; size: [number, number]; label: string; note?: string };
  /** Labels on the photo: position in percent, and a fact from the product sheet. */
  spots?: Spot[];
  color: string;
  light: boolean;
  word: string;
  line?: string;
  facts?: [string, string][];
}

export const SHOWCASE: Record<number, Look & { title: string }> = {
  10: { title: 'iPhone 16 Pro Max', image: '/showcase/phone.webp', small: '/showcase/phone-s.webp', size: [384, 739], spots: [{ x: 20, y: 21, label: '48 MP camera', text: '48 MP main camera and 48 MP ultra-wide, with a 12 MP 5x telephoto.' }, { x: 70, y: 45, label: '6.9-inch screen', text: 'OLED at 2868 x 1320, up to 120 Hz, and it can stay on.' }, { x: 14, y: 72, label: 'Titanium', text: 'Grade 5 titanium. The phone weighs 227 g.' }], color: '#c9974c', light: true, word: 'هاتف', line: 'A 6.9-inch display that stays on, in desert titanium.', facts: [['Storage', '512 GB'], ['Battery', 'Up to 33 h of video'], ['Weight', '227 g']] },
  43: { title: 'Apple Watch Ultra 2', image: '/showcase/watch.webp', small: '/showcase/watch-s.webp', size: [617, 743], more: { image: '/showcase/watch-strap.webp', small: '/showcase/watch-strap-s.webp', size: [760, 901], label: 'On a stand', note: 'This photo shows another strap.' }, spots: [{ x: 36, y: 40, label: 'Depth gauge', text: 'Reads depth down to 40 m. The watch resists water to 100 m.' }, { x: 62, y: 66, label: 'Titanium case', text: '49 mm titanium case with a flat sapphire crystal. 61.4 g.' }], color: '#0b7285', light: false, word: 'ساعة', line: 'Titanium, sapphire crystal, and made to go under water.', facts: [['Case', '49 mm titanium'], ['Water', '100 m resistance'], ['Weight', '61.4 g']] },
  1: { title: 'MacBook Pro 16"', image: '/showcase/laptop.webp', small: '/showcase/laptop-s.webp', size: [874, 660], spots: [{ x: 42, y: 36, label: 'XDR screen', text: '16.2 inches, 3456 x 2234, up to 120 Hz and 1600 nits at peak.' }, { x: 56, y: 72, label: 'M3 Max', text: '16-core CPU and 40-core GPU, with 36 GB of memory.' }], color: '#9c2f4c', light: false, word: 'حاسوب', line: 'M3 Max power for 3D, code and long edits.', facts: [['Chip', 'M3 Max, 40-core GPU'], ['Memory', '36 GB'], ['Battery', 'Up to 22 h of video']] },
  19: { title: 'Sony WH-1000XM5', image: '/showcase/cans.webp', small: '/showcase/cans-s.webp', size: [506, 670], spots: [{ x: 80, y: 80, label: 'Noise cancelling', text: 'Two processors and eight microphones cancel the noise.' }, { x: 88, y: 50, label: 'Stepless slider', text: 'It moves freely, with no fixed steps.' }, { x: 26, y: 72, label: 'Soft leather', text: 'Soft-fit leather. The headphones weigh 250 g.' }], color: '#c5ccd9', light: true, word: 'صوت', line: 'Noise cancelling from eight microphones.', facts: [['Battery', '30 h, cancelling on'], ['Bluetooth', '5.2 with LDAC'], ['Weight', '250 g']] },
  35: { title: 'PlayStation 5 Pro', image: '/showcase/console.webp', small: '/showcase/console-s.webp', size: [790, 845], spots: [{ x: 18, y: 42, label: '4K at 120 fps', text: 'Up to 120 frames a second in 4K, with 8K output.' }, { x: 80, y: 80, label: 'Controller', text: 'A DualSense wireless controller is in the box.' }], color: '#1f4fd1', light: false, word: 'لعب', line: 'Up to 120 frames a second in 4K.', facts: [['Storage', '2 TB'], ['Output', '4K at 120 fps, 8K'], ['Wireless', 'Wi-Fi 7']] },
  12: { title: 'Galaxy S25 Ultra', image: '/showcase/ultra.webp', small: '/showcase/ultra-s.webp', size: [907, 452], spots: [{ x: 34, y: 60, label: '200 MP camera', text: '200 MP main camera, 50 MP ultra-wide and two telephotos.' }, { x: 78, y: 62, label: 'Titanium frame', text: 'Titanium frame, rated IP68. 218 g.' }], color: '#e5672b', light: true, word: 'صورة', line: 'A 200 MP camera and a pen in the same body.', facts: [['Screen', '6.9 inches'], ['Main camera', '200 MP'], ['Weight', '218 g']] },
};

const BY_CATEGORY: Record<number, Look> = {
  1: { color: '#9c2f4c', light: false, word: 'حاسوب' },
  2: { color: '#e5672b', light: true, word: 'هاتف' },
  3: { color: '#c5ccd9', light: true, word: 'صوت' },
  4: { color: '#0b7285', light: false, word: 'ذكي' },
  5: { color: '#1f4fd1', light: false, word: 'لعب' },
  6: { color: '#c9974c', light: true, word: 'مكتب' },
};

/** Products with a photo that are not on the wall. Authors and licences are in credits.ts. */
const PHOTOS: Record<number, Pick<Look, 'image' | 'small' | 'size' | 'full' | 'note'>> = {
  23: { image: '/showcase/airpods.webp', small: '/showcase/airpods-s.webp', size: [1000, 667], full: true, note: 'Photographed with the earlier Lightning case. This product comes with the USB-C case.' },
  38: { image: '/showcase/mouse.webp', small: '/showcase/mouse-s.webp', size: [760, 933], full: true, note: 'The photo shows the pink version.' },
  41: { image: '/showcase/edge.webp', small: '/showcase/edge-s.webp', size: [1000, 657], full: true },
};

export const lookFor = (id: number, category: number): Look =>
  SHOWCASE[id] ?? { ...(BY_CATEGORY[category] ?? BY_CATEGORY[6]), ...PHOTOS[id] };

export const WALL_ORDER = [10, 43, 1, 19, 35, 12];

export const CATEGORY_LABELS: Record<number, string> = {
  1: 'Laptops', 2: 'Phones & tablets', 3: 'Audio', 4: 'Wearables & home', 5: 'Gaming', 6: 'Accessories',
};
