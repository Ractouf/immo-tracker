// Every call to the immo-tracker backend goes through here. Nothing else touches server/data/listings.json:
// the backend owns it, and writing it from two processes at once would lose changes.
import { request } from 'node:http';
import type { Listing, ListingPatch, ListingStatus, SyncSummary } from '../../server/src/listings/listing.model.ts';

export type { Listing, ListingPatch, ListingStatus, SyncSummary };
export const STATUSES = ['pending', 'oui', 'peutetre', 'non'] as const satisfies readonly ListingStatus[];

const BASE_URL = process.env.IMMO_TRACKER_API ?? 'http://localhost:3000';

// node:http rather than fetch, which gives up after 5 minutes: a big sync can take longer.
export function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = request(`${BASE_URL}${path}`, { method, headers: { 'Content-Type': 'application/json' } }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => (text += chunk));
      res.on('error', reject);
      res.on('end', () => {
        if ((res.statusCode ?? 500) >= 400) reject(new Error(`Backend ${method} ${path}: ${res.statusCode} ${text.slice(0, 300)}`));
        else resolve((text ? JSON.parse(text) : null) as T);
      });
    });
    req.on('error', () => reject(new Error(`The immo-tracker backend is not reachable at ${BASE_URL}. Start it with "npm run dev" in immo-tracker/server.`)));
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

export const listListings = (status?: ListingStatus) => api<Listing[]>('GET', status ? `/listings?status=${status}` : '/listings');

export const listRemoved = () => api<Listing[]>('GET', '/listings?removed=true');

export const updateListing = (id: string, patch: ListingPatch) => api<Listing>('PATCH', `/listings/${encodeURIComponent(id)}`, patch);
