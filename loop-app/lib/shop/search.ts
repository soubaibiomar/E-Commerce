import type { ShopProduct } from './catalog';

/**
 * Catalogue search for the browser. It accepts small spelling mistakes and the common French,
 * Arabic and Darija words for each kind of product. No other module is needed at run time.
 */
type Test = (p: ShopProduct) => boolean;
const named = (pattern: RegExp): Test => (p) => pattern.test(p.name);

const KINDS: [string, Test][] = [
  ['casque casques kask headphone headphones headset سماعات سماعه كاسك', named(/WH-1000|AirPods Max|QuietComfort|Momentum|Headset/i)],
  ['ecouteur ecouteurs earbuds ايربودز', named(/AirPods Pro|WF-1000/i)],
  ['ordinateur ordinateurs laptop laptops pc حاسوب حاسب بيسي لابتوب', (p) => p.category === 1],
  ['telephone telephones smartphone phone phones gsm هاتف هواتف تيليفون تلفون جوال موبايل', (p) => p.category === 2 && !/ipad|tab /i.test(p.name)],
  ['portable portables', (p) => p.category === 1 || p.category === 2],
  ['tablette tablettes tablet tablets تابلت طابليت', named(/ipad|\btab\b/i)],
  ['montre montres watch watches ساعه ساعات مكانه', named(/watch|fenix/i)],
  ['manette manettes controller مانيت', named(/controller/i)],
  ['clavier claviers keyboard كلافيي', named(/keyboard/i)],
  ['souris mouse ماوس فاره', named(/mouse/i)],
  ['chargeur chargeurs charger شاحن شارجور', named(/charger|charging/i)],
  ['batterie powerbank بطاريه', named(/power bank/i)],
  ['enceinte enceintes speaker speakers بافل', named(/speaker|soundbar/i)],
  ['ecran ecrans moniteur monitor screen شاشه', named(/monitor/i)],
  ['console consoles كونسول', named(/console|switch oled/i)],
  ['jeu jeux gaming العاب لعب', (p) => p.category === 5],
  ['housse sacoche sleeve', named(/sleeve/i)],
  ['cable cables كابل', named(/powerline/i)],
  ['bague ring خاتم', named(/oura ring/i)],
  ['ampoule ampoules lampe lumiere ضو', named(/hue/i)],
  ['سوني', named(/sony/i)], ['ايفون', named(/iphone/i)], ['سامسونج سامسونغ', named(/samsung/i)],
  ['ps ps5 بلايستيشن بلاستيشن', named(/playstation/i)], ['ماكبوك', named(/macbook/i)], ['شاومي', named(/xiaomi/i)], ['ابل', (p) => p.brand === 'Apple'],
];
const MEANING = new Map(KINDS.flatMap(([words, test]) => words.split(' ').map((w) => [w, test] as const)));
const FILLER = new Set('le la les de des du un une pour avec et the a an of for with and prix combien price how much is coute بشحال ديال في و ثمن سعر'.split(' '));

/** Lower case, no accents, and one spelling for Arabic letters that people swap. */
export const plain = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const split = (s: string) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => (w.length > 4 ? w.replace(/^ال/, '') : w));

/** Edits between two words; two swapped neighbours count as one. */
export function distance(a: string, b: string) {
  let older: number[] = [];
  let old = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j - 1] + 1, old[j] + 1, old[j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], older[j - 2] + 1);
    }
    older = old;
    old = row;
  }
  return old[b.length];
}
const allowed = (w: string) => (w.length < 4 || /^\d+$/.test(w) ? 0 : w.length < 8 ? 1 : 2);

interface Entry { p: ShopProduct; text: string; tokens: string[] }
type Score = (e: Entry) => number;

/** One typed word becomes a score per product. Guessing starts only when the word is unknown. */
function reader(word: string, entries: Entry[], vocabulary: string[]): Score {
  const literal: Score = (e) => (e.tokens.includes(word) ? 4 : e.tokens.some((t) => t.startsWith(word)) ? 3 : e.text.includes(word) ? 2 : 0);
  const kinds = [...MEANING].filter(([w]) => w === word || (word.length > 2 && w.startsWith(word))).map(([, test]) => test);
  if (kinds.length || entries.some((e) => literal(e))) return (e) => Math.max(literal(e), kinds.some((test) => test(e.p)) ? 3 : 0);
  const limit = allowed(word);
  if (!limit) return () => 0;
  const gap = (t: string) => Math.min(distance(word, t), word.length > 4 && t.length > word.length ? distance(word, t.slice(0, word.length)) : Infinity);
  const near = vocabulary.map((t) => [t, gap(t)] as const).filter(([, d]) => d <= limit);
  const best = Math.min(...near.map(([, d]) => d));
  const meant = near.filter(([, d]) => d === best).map(([t]) => t);
  const tests = meant.flatMap((t) => MEANING.get(t) ?? []);
  return (e) => (meant.some((t) => e.tokens.includes(t)) || tests.some((test) => test(e.p)) ? 1 : 0);
}

export interface SearchResult {
  found: ShopProduct[];
  /** Filled only when nothing was found. */
  closest: ShopProduct[];
}

export function search(products: ShopProduct[], query: string, labels: Record<number, string> = {}): SearchResult {
  const typed = split(query);
  const words = typed.filter((w) => !FILLER.has(w));
  if (!words.length) return { found: products, closest: [] };
  const entries = products.map((p): Entry => {
    const text = plain(`${p.name} ${p.brand} ${labels[p.category] ?? ''}`);
    return { p, text, tokens: split(text) };
  });
  const vocabulary = [...new Set([...entries.flatMap((e) => e.tokens), ...MEANING.keys()])].filter((t) => t.length > 2);
  const scores = words.map((w) => reader(w, entries, vocabulary));
  const ranked = entries.map((e) => ({ p: e.p, each: scores.map((s) => s(e)) }));
  const sum = (r: { each: number[] }) => r.each.reduce((a, b) => a + b, 0);
  const order = (list: typeof ranked) => list.sort((a, b) => sum(b) - sum(a)).map((r) => r.p);
  const found = order(ranked.filter((r) => r.each.every(Boolean)));
  if (found.length) return { found, closest: [] };
  return { found, closest: order(ranked.filter((r) => r.each.some(Boolean))).sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0)).slice(0, 4) };
}
