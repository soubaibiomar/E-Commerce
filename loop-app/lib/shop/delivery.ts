/**
 * The only place for delivery, returns, warranty and contact terms.
 * DEMO CONTENT: these are sample values for a fictional shop. Replace them, then set `demo` to false.
 */
export const TERMS = {
  demo: true,
  zones: [
    { id: 'casablanca', label: 'Casablanca', cities: ['casablanca', 'casa', 'dar el beida', 'dar beida', 'الدار البيضاء', 'كازا', 'كازابلانكا'], fee: 0, days: [1, 2] },
    // The last zone takes every city that no other zone names.
    { id: 'other', label: 'Other cities', cities: [], fee: 45, days: [2, 4] },
  ],
  returnDays: 7,
  /** Used when the product sheet doesn't name its own warranty. */
  warranty: '12 months',
  email: 'contact@zeytech.example',
} as const;

export type Zone = (typeof TERMS.zones)[number];
export type ZoneId = Zone['id'];

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export const zoneById = (id: ZoneId): Zone => TERMS.zones.find((z) => z.id === id)!;

/** "Casablanca", "CASA" and "Casablanca Maarif" are all Casablanca. */
export function zoneForCity(city: string): Zone {
  const first = plain(city.split(/[,،(/-]/)[0]);
  return TERMS.zones.find((z) => (z.cities as readonly string[]).some((c) => `${first} `.startsWith(`${plain(c)} `))) ?? TERMS.zones[TERMS.zones.length - 1];
}

const day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Africa/Casablanca' });
const DAY = 86_400_000;

/** "Sun 3 Jan to Mon 4 Jan", counted in calendar days from today in Morocco. */
export const arrival = (zone: Zone, now = Date.now()) => `${day.format(now + zone.days[0] * DAY)} to ${day.format(now + zone.days[1] * DAY)}`;
export const feeText = (fee: number) => (fee ? `${fee.toLocaleString('en-US')} MAD` : 'Free');
