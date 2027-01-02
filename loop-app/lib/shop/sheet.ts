/** Reads the free-text product sheet: key facts, groups and real dimensions. */
type Specs = [string, string][];

const KEY_SPECS: Record<number, string[]> = {
  1: ['Processor', 'RAM', 'Storage', 'Display'],
  2: ['Display', 'Chipset', 'Storage', 'Battery Capacity'],
  3: ['Battery Life', 'Active Noise Cancellation', 'Connectivity', 'Weight'],
  4: ['Type', 'Material', 'Power Output or Sensors', 'Compatibility'],
  5: ['Connectivity', 'Sensor or Switch', 'Polling Rate', 'Weight'],
  6: ['Type', 'Power Output or Sensors', 'Material', 'Compatibility'],
};
// The sheet has one key for several kinds of product, so a label can be clearer than its key.
const LABELS: Record<string, string> = {
  RAM: 'Memory', Chipset: 'Chip', 'Camera Main': 'Main camera', 'Camera Selfie': 'Front camera', 'Battery Capacity': 'Battery',
  'Battery Life': 'Battery', 'Charging Speed': 'Charging', OS: 'System', 'Active Noise Cancellation': 'Noise cancelling',
  'Power Output or Sensors': 'Power and sensors', 'Sensor or Switch': 'Inside', 'Polling Rate': 'Speed', 'RGB Lighting': 'Lighting',
  'Dimensions Weight': 'Size and weight', 'Device Type': 'Type', 'Driver Size': 'Drivers', 'Frequency Response': 'Frequency range', Compatibility: 'Works with',
};
const GROUPS: [string, string[]][] = [
  ['Performance', ['Processor', 'Chipset', 'GPU', 'RAM', 'Storage', 'OS', 'Sensor or Switch', 'Polling Rate']],
  ['Screen and cameras', ['Display', 'Camera Main', 'Camera Selfie']],
  ['Sound', ['Driver Size', 'Frequency Response', 'Active Noise Cancellation']],
  ['Battery and power', ['Battery Life', 'Battery Capacity', 'Charging Speed', 'Power Output or Sensors']],
  ['Connections', ['Connectivity', 'Ports', 'Compatibility']],
  ['Body', ['Type', 'Device Type', 'Material', 'Dimensions Weight', 'Weight', 'RGB Lighting']],
  ['Warranty', ['Warranty']],
];
export const specLabel = (key: string) => LABELS[key] ?? key;

/** The part before the brackets: "Apple A18 Pro (3nm, ...)" becomes "Apple A18 Pro". */
const short = (value: string) => value.split(/ \(| \+ | \/ |, /)[0];

export function keySpecs(category: number, specs: Specs) {
  const wanted = KEY_SPECS[category] ?? [];
  const rows = [...wanted.flatMap((k) => specs.filter(([key]) => key === k)), ...specs.filter(([key]) => !wanted.includes(key) && key !== 'Warranty')];
  return rows.slice(0, 4).map(([k, v]): [string, string] => {
    const text = short(v);
    return [specLabel(k), /^yes$/i.test(text) ? v.replace(/^yes \(|\)$/gi, '').split(':')[0] : text];
  });
}

export function groupSpecs(specs: Specs) {
  const known = new Set(GROUPS.flatMap(([, keys]) => keys));
  return [...GROUPS.map(([title, keys]) => ({ title, rows: specs.filter(([k]) => keys.includes(k)) })), { title: 'More', rows: specs.filter(([k]) => !known.has(k)) }]
    .filter((g) => g.rows.length);
}

export interface Size { width: number; height: number; depth: number; part: string | null }

/** Millimetres from the sheet, or null. A kit with several parts has no single size. */
export function sizeOf(category: number, name: string, specs: Specs): Size | null {
  const text = specs.find(([k]) => k === 'Dimensions Weight')?.[1] ?? specs.find(([k]) => k === 'Weight')?.[1] ?? '';
  const all = [...text.matchAll(/(?:(\w+): )?(\d+(?:\.\d+)?) ?[x×] ?(\d+(?:\.\d+)?) ?[x×] ?(\d+(?:\.\d+)?) ?mm(?: \((\w+)\))?/g)];
  const pick = all.find((m) => /^(Folded|External)$/.test(m[1] ?? '')) ?? (all.length === 1 && !/^(?:Bulb|Bridge)$/.test(all[0][1] ?? '') ? all[0] : null);
  if (!pick) return null;
  const [a, b, c] = [2, 3, 4].map((i) => Number(pick[i]));
  // Phones, tablets and watches are listed height first; everything else width first.
  const tall = category === 2 || /watch/i.test(name);
  const part = [pick[1], pick[5]].find((w) => /^(Folded|External)$/.test(w ?? '')) ?? null;
  return { width: tall ? b : a, height: tall ? a : b, depth: c, part: part && part.toLowerCase() };
}
