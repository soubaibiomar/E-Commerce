import { mad } from './format';
import type { ShopProduct } from './catalog';

/**
 * Deterministic answers from catalogue rows. No language model is involved, so a price
 * or a stock level can never be invented.
 */
export type Lang = 'ar' | 'fr' | 'en';

const ALIASES: [RegExp, string][] = [
  [/سوني/g, 'sony'], [/[اآ]يفون/g, 'iphone'], [/سامسون[غج]/g, 'samsung'], [/بلا?يستيشن|بلاي ستيشن/g, 'playstation'],
  [/ماك ?بوك/g, 'macbook'], [/شاومي/g, 'xiaomi'], [/[اآ]بل/g, 'apple'], [/ps ?5/g, 'playstation 5'],
];
// "Headphones" means over-ear models, which the catalogue keeps in one group with speakers.
const KINDS: [RegExp, (p: ShopProduct) => boolean][] = [
  [/سماعات|كاسك|casque|headphone|headset|kit ?l?kask/, (p) => /WH-1000|AirPods Max|QuietComfort|Momentum|Headset/i.test(p.name)],
  [/[ée]couteurs|earbuds|[اآ]يربودز/, (p) => /AirPods Pro|WF-1000/i.test(p.name)],
  [/حاسوب|بيسي|ordinateur|laptop|\bpc\b/, (p) => p.category === 1],
  [/هاتف|تيليفون|تلفون|t[ée]l[ée]phone|\bphone|smartphone/, (p) => p.category === 2 && !/ipad|tab /i.test(p.name)],
  [/ساعة|مكانة|montre|watch/, (p) => /watch|fenix/i.test(p.name)],
  [/manette|controller/, (p) => /controller/i.test(p.name)],
  [/clavier|keyboard/, (p) => /keyboard/i.test(p.name)],
  [/souris|mouse/, (p) => /mouse/i.test(p.name)],
  [/chargeur|charger|شارجور/, (p) => /charger|charging stand/i.test(p.name)],
];
const IGNORED = new Set(['the', 'and', 'with', 'for', 'pro', 'max', 'ultra', 'plus', 'smart', 'wireless', 'edition', 'model', 'noise', 'black', 'gaming', 'watch']);

export function detectLang(text: string): Lang {
  if (/[\u0600-\u06ff]/.test(text) || /\b(ch[h7]al|bch?[h7]al|bghit|wach|kayn|dyal|taman)\b/i.test(text)) return 'ar';
  if (/\b(combien|prix|co[uû]te|est-ce|avez|vous|casque|livraison|commande|bonjour|le|la|les|un|une)\b/i.test(text)) return 'fr';
  return 'en';
}

const TEXT = {
  ar: {
    order: 'باش تشوف الطلب ديالك، دخل رقم الطلب والهاتف فصفحة تتبع الطلب.',
    none: 'ما فهمتش شنو المنتج. كتب ليا الماركة ولا النوع، بحال: بشحال سماعات Sony؟',
    one: (p: ShopProduct) => `${p.name}: الثمن هو ${mad(p.price)}. ${p.stock ? 'كاين فالمخزون.' : 'سالا من المخزون دابا.'}`,
    many: (n: number) => `لقيت ${n} ديال المنتجات، من الأرخص للأغلى:`,
  },
  fr: {
    order: 'Pour suivre une commande, entrez son numéro et votre téléphone sur la page de suivi.',
    none: 'Je n’ai pas reconnu le produit. Donnez une marque ou un type, par exemple : combien coûte le casque Sony ?',
    one: (p: ShopProduct) => `${p.name} : ${mad(p.price)}. ${p.stock ? 'En stock.' : 'En rupture pour le moment.'}`,
    many: (n: number) => `J’ai trouvé ${n} produits, du moins cher au plus cher :`,
  },
  en: {
    order: 'To follow an order, enter its number and your phone on the order page.',
    none: 'I didn’t recognise the product. Give me a brand or a type, such as: how much are the Sony headphones?',
    one: (p: ShopProduct) => `${p.name}: ${mad(p.price)}. ${p.stock ? 'In stock.' : 'Out of stock right now.'}`,
    many: (n: number) => `I found ${n} products, cheapest first:`,
  },
} as const;

export function answer(message: string, products: ShopProduct[]) {
  const lang = detectLang(message);
  const t = TEXT[lang];
  let q = message.toLowerCase().replace(/[؟،؛]/g, ' ');
  for (const [from, to] of ALIASES) q = q.replace(from, to);

  if (/\b(order|track|commande|suivi|colis|parcel)\b|طلب|كوموند|فين وصل/.test(q)) {
    return { lang, kind: 'order' as const, text: t.order, products: [] };
  }

  const kinds = KINDS.filter(([pattern]) => pattern.test(q)).map(([, test]) => test);
  const words = new Set(q.split(/[^a-z0-9\u0600-\u06ff]+/).filter(Boolean));
  const scored = products
    .filter((p) => !kinds.length || kinds.some((test) => test(p)))
    .map((p) => {
      const tokens = new Set(p.name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !IGNORED.has(w)));
      let score = 0;
      for (const token of tokens) if (words.has(token)) score += token.length > 2 ? 2 : 1;
      // Words such as "pro" only separate products that already matched.
      if (score) for (const w of ['pro', 'max', 'ultra', 'air']) if (words.has(w) && p.name.toLowerCase().includes(w)) score += 1;
      return { p, score };
    });
  const best = Math.max(0, ...scored.map((s) => s.score));
  if (best < 2 && !kinds.length) return { lang, kind: 'none' as const, text: t.none, products: [] };
  const found = scored.filter((s) => s.score === best).map((s) => s.p).sort((a, b) => a.price - b.price);
  if (!found.length) return { lang, kind: 'none' as const, text: t.none, products: [] };
  return {
    lang,
    kind: 'products' as const,
    text: found.length === 1 ? t.one(found[0]) : t.many(found.length),
    products: found.slice(0, 4),
  };
}
