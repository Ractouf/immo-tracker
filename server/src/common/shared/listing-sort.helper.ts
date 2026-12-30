export type SortDirection = 1 | -1;

export const PEB_ORDER = ['A++', 'A+', 'A', 'B', 'C', 'D', 'E', 'F', 'G'];

interface SortableListing {
  price: number | null;
  netHabitableSurface: number | null;
  peb: string | null;
  firstSeenAt: string;
  priceHistory: { price: number }[];
  groupHistory?: { priceHistory: { price: number }[] }[];
  trueCost?: { total: number } | null;
}

type SortKey = (listing: SortableListing) => number | string | null;

export const LISTING_SORTS = {
  price: { key: (l) => l.price, defaultDirection: 1 },
  trueCost: { key: (l) => l.trueCost?.total ?? null, defaultDirection: 1 },
  pricePerSqm: { key: (l) => (l.price !== null && l.netHabitableSurface ? l.price / l.netHabitableSurface : null), defaultDirection: 1 },
  surface: { key: (l) => l.netHabitableSurface, defaultDirection: -1 },
  peb: { key: (l) => (l.peb && PEB_ORDER.includes(l.peb) ? PEB_ORDER.indexOf(l.peb) : null), defaultDirection: 1 },
  priceDrop: { key: priceDrop, defaultDirection: -1 },
  firstSeen: { key: (l) => l.firstSeenAt, defaultDirection: 1 },
} satisfies Record<string, { key: SortKey; defaultDirection: SortDirection }>;

export type ListingSort = keyof typeof LISTING_SORTS;

export function sortBy<T>(listings: T[], key: (listing: T) => number | string | null, direction: SortDirection): T[] {
  return listings
    .map((listing) => ({ listing, value: key(listing) }))
    .sort((a, b) => {
      if (a.value === null) return b.value === null ? 0 : 1;
      if (b.value === null) return -1;
      return (a.value < b.value ? -1 : a.value > b.value ? 1 : 0) * direction;
    })
    .map(({ listing }) => listing);
}

function priceDrop(listing: SortableListing): number | null {
  if (listing.price === null) return null;
  const members = [...(listing.groupHistory ?? []), listing];
  const highest = Math.max(...members.flatMap((m) => m.priceHistory.map((e) => e.price)), listing.price);
  return (highest - listing.price) / highest;
}
