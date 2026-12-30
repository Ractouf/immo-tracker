export interface AgencyStats {
  agencyName: string;
  total: number;
  active: number;
  pending: number;
  oui: number;
  peutetre: number;
  non: number;
  soldCount: number;
  removedCount: number;
  avgPrice: number | null;
  municipalities: { locality: string; count: number }[];
}

interface AgencyListing {
  agencyName: string | null;
  status: 'pending' | 'oui' | 'peutetre' | 'non';
  price: number | null;
  flagMain: string | null;
  removedAt?: string | null;
}

export function computeAgencyStats<T extends AgencyListing>(listings: T[], unknownAgency: string, communeOf: (listing: T) => string): AgencyStats[] {
  const byAgency = groupBy(listings, (l) => l.agencyName?.trim() || unknownAgency);
  return [...byAgency]
    .map(([agencyName, homes]): AgencyStats => {
      const priced = homes.filter((l) => l.price !== null);
      const count = (status: AgencyListing['status']) => homes.filter((l) => l.status === status).length;
      const removedCount = homes.filter((l) => l.removedAt).length;
      const communes = groupBy(homes.filter((l) => l.status !== 'non'), communeOf);
      return {
        agencyName,
        total: homes.length,
        active: homes.length - removedCount,
        pending: count('pending'),
        oui: count('oui'),
        peutetre: count('peutetre'),
        non: count('non'),
        soldCount: homes.filter((l) => l.flagMain === 'sold').length,
        removedCount,
        avgPrice: priced.length ? Math.round(priced.reduce((sum, l) => sum + l.price!, 0) / priced.length) : null,
        municipalities: [...communes]
          .map(([locality, list]) => ({ locality, count: list.length }))
          .sort((a, b) => b.count - a.count || a.locality.localeCompare(b.locality)),
      };
    })
    .sort((a, b) => b.oui - a.oui || b.peutetre - a.peutetre || b.non - a.non);
}

function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
  return groups;
}

export function communeCounts(stats: AgencyStats): string[] {
  return stats.municipalities.map((m) => `${m.locality} (${m.count})`);
}
