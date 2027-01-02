const BY_SA = { licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' };
const CC0 = { licence: 'CC0 1.0', licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' };
const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`;

export interface Credit { product: number; image: string; title: string; author: string; source: string; licence: string; licenceUrl: string; changes: string }

/** Photos by other people. The licence asks for the author, the source, the licence and the changes. */
export const CREDITS: Credit[] = [
  { product: 41, image: '/showcase/edge.webp', title: 'DualSense Edge Controller', author: 'Sonson2', source: commons('DualSense_Edge_Controller.jpg'), ...CC0, changes: 'Made smaller.' },
  { product: 23, image: '/showcase/airpods.webp', title: 'AirPods Pro (2nd generation)', author: 'Hajoon0102', source: commons('AirPods_Pro_(2nd_generation).jpg'), ...BY_SA, changes: 'Cropped and made smaller.' },
  { product: 38, image: '/showcase/mouse.webp', title: 'Logitech Pro X Superlight 2 sample 20231216', author: 'Solomon203', source: commons('Logitech_Pro_X_Superlight_2_sample_20231216.jpg'), ...BY_SA, changes: 'Cropped and made smaller.' },
  { product: 43, image: '/showcase/watch-strap.webp', title: 'Apple Watch Ultra 2', author: 'Pangalau', source: commons('Apple_Watch_Ultra_2.jpg'), ...BY_SA, changes: 'Made smaller.' },
];
export const creditFor = (image?: string) => CREDITS.find((c) => c.image === image);
