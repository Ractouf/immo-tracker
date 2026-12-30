import type { Listing } from '../../../server/src/listings/listing.type.ts';

const PEB_ORDER = ['A++', 'A+', 'A', 'B', 'C', 'D', 'E', 'F', 'G'];

const SORT_KEYS = {
  price: (l: Listing) => l.price,
  trueCost: (l: Listing) => l.trueCost?.total ?? null,
  pricePerSqm: (l: Listing) => (l.price !== null && l.netHabitableSurface ? l.price / l.netHabitableSurface : null),
  surface: (l: Listing) => l.netHabitableSurface,
  peb: (l: Listing) => (l.peb && PEB_ORDER.includes(l.peb) ? PEB_ORDER.indexOf(l.peb) : null),
  priceDrop,
  firstSeen: (l: Listing) => l.firstSeenAt,
} satisfies Record<string, (l: Listing) => number | string | null>;

export const SORT_FIELDS = ['recent', ...Object.keys(SORT_KEYS)] as ['recent', ...(keyof typeof SORT_KEYS)[]];

export function sortListings(listings: Listing[], field: (typeof SORT_FIELDS)[number], order: 'asc' | 'desc'): Listing[] {
  if (field === 'recent') return order === 'desc' ? listings : [...listings].reverse();
  const key = SORT_KEYS[field];
  const direction = order === 'asc' ? 1 : -1;
  return listings
    .map((listing) => ({ listing, value: key(listing) }))
    .sort((a, b) => {
      if (a.value === null) return b.value === null ? 0 : 1;
      if (b.value === null) return -1;
      return (a.value < b.value ? -1 : a.value > b.value ? 1 : 0) * direction;
    })
    .map(({ listing }) => listing);
}

function priceDrop(l: Listing): number | null {
  if (l.price === null) return null;
  const highest = Math.max(...[...(l.groupHistory ?? []), l].flatMap((m) => m.priceHistory.map((e) => e.price)), l.price);
  return (highest - l.price) / highest;
}
