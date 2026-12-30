import type { Listing } from '../../../server/src/listings/listing.type.ts';

export function agencyStats(listings: Listing[]) {
  const byAgency = Map.groupBy(listings, (l) => l.agencyName?.trim() || 'Unknown agency');
  return [...byAgency].map(([agency, homes]) => {
    const priced = homes.filter((l) => l.price !== null);
    const communes = Map.groupBy(homes.filter((l) => l.status !== 'non'), (l) => l.locality ?? l.postalCode ?? 'Unknown');
    const count = (status: Listing['status']) => homes.filter((l) => l.status === status).length;
    return {
      agency,
      total: homes.length,
      online: homes.filter((l) => !l.removedAt).length,
      pending: count('pending'),
      oui: count('oui'),
      peutetre: count('peutetre'),
      non: count('non'),
      sold: homes.filter((l) => l.flagMain === 'sold' || l.removedReason === 'sold').length,
      removed: homes.filter((l) => l.removedAt).length,
      avgPrice: priced.length ? Math.round(priced.reduce((sum, l) => sum + l.price!, 0) / priced.length) : null,
      communes: [...communes].sort(([, a], [, b]) => b.length - a.length).map(([name, list]) => `${name} (${list.length})`),
    };
  }).sort((a, b) => b.oui - a.oui || b.peutetre - a.peutetre || b.non - a.non);
}
