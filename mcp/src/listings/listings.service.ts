import type { Listing, ListingPatch, ListingStatus } from '../../../server/src/listings/listing.type.ts';
import { api } from '../common/api.helper.ts';
import { listingIds } from './listings.helper.ts';

export const STATUSES = ['pending', 'oui', 'peutetre', 'non'] as const satisfies readonly ListingStatus[];

export const listListings = (status?: ListingStatus) => api<Listing[]>('GET', status ? `/listings?status=${status}` : '/listings');

export const listRemoved = () => api<Listing[]>('GET', '/listings?removed=true');

export const updateListing = (id: string, patch: ListingPatch) => api<Listing>('PATCH', `/listings/${encodeURIComponent(id)}`, patch);

export async function findListing(id: string): Promise<Listing> {
  const found = [...(await listListings()), ...(await listRemoved())].find((l) => listingIds(l).includes(id));
  if (!found) throw new Error(`No listing ${id}`);
  return found;
}
