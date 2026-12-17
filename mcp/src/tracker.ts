// Every call to the immo-tracker backend goes through here. The MCP never touches
// server/data/listings.json or the listing sites directly: the backend owns both, and writing
// the file from two processes at once would lose changes.

import type { Listing, ListingStatus } from '../../server/src/listings/listing.model.ts';

export type { Listing, ListingStatus };
export const STATUSES = ['pending', 'oui', 'peutetre', 'non'] as const satisfies readonly ListingStatus[];

const BASE_URL = process.env.IMMO_TRACKER_API ?? 'http://localhost:3000';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new Error(`The immo-tracker backend is not reachable at ${BASE_URL}. Start it with "npm run dev" in immo-tracker/server.`);
  }
  if (!response.ok) {
    throw new Error(`Backend ${init?.method ?? 'GET'} ${path} failed: ${response.status} ${await response.text()}`);
  }
  return (await response.json()) as T;
}

export function listListings(status?: ListingStatus): Promise<Listing[]> {
  return request(status ? `/listings?status=${status}` : '/listings');
}

/** The tracked listing plus its full ad, read live from its site (Immoweb, Immovlan…) by the backend. */
export function listingDetails(id: string): Promise<{ listing: Listing; ad: unknown }> {
  return request(`/listings/${encodeURIComponent(id)}/details`);
}

/** Applies every update in one backend write. */
export function updateListings(
  updates: { id: string; status: ListingStatus; ownerNote?: string }[],
): Promise<{ id: string; error?: string }[]> {
  return request('/listings', { method: 'PATCH', body: JSON.stringify({ updates }) });
}
