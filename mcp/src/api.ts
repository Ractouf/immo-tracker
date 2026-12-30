import { request } from 'node:http';
import type { ChecklistItem, ChecklistTemplateItem, CostSettings, Listing, ListingPatch, ListingStatus, SyncSummary, VisitPatch, VisitStage } from '../../server/src/listings/listing.type.ts';
import type { ListingSearch } from '../../server/src/searches/search.type.ts';
import type { CommuteMode, Destination, DestinationInput } from '../../server/src/destinations/destination.type.ts';

export type { CostSettings, CommuteMode, Destination, DestinationInput, ChecklistItem, ChecklistTemplateItem, Listing, ListingPatch, ListingSearch, ListingStatus, SyncSummary, VisitPatch };
export const STATUSES = ['pending', 'oui', 'peutetre', 'non'] as const satisfies readonly ListingStatus[];
export const VISIT_STAGES = ['a_contacter', 'contacte', 'dossier', 'accepte', 'refuse', 'abandon'] as const satisfies readonly VisitStage[];

const BASE_URL = process.env.IMMO_TRACKER_API ?? 'http://localhost:3000';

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

export const listSearches = () => api<ListingSearch[]>('GET', '/searches');

export const sync = () => api<SyncSummary>('POST', '/listings/sync');

export const listChecklist = () => api<ChecklistTemplateItem[]>('GET', '/checklist');

export const saveChecklistPoint = ({ id, ...point }: Omit<ChecklistTemplateItem, 'id'> & { id?: string }) =>
  id ? api<ChecklistTemplateItem>('PUT', `/checklist/${encodeURIComponent(id)}`, point) : api<ChecklistTemplateItem>('POST', '/checklist', point);

export const removeChecklistPoint = (id: string) => api<void>('DELETE', `/checklist/${encodeURIComponent(id)}`);

export const COMMUTE_MODES = ['transit', 'bike', 'car'] as const satisfies readonly CommuteMode[];

export const listDestinations = () => api<Destination[]>('GET', '/destinations');

export const searchAddress = (query: string) => api<(Omit<DestinationInput, 'label' | 'preferred'> & { street: string | null })[]>('GET', `/destinations/search?q=${encodeURIComponent(query)}`);

export const saveDestination = ({ id, ...destination }: DestinationInput & { id?: string }) =>
  id ? api<Destination>('PUT', `/destinations/${encodeURIComponent(id)}`, destination) : api<Destination>('POST', '/destinations', destination);

export const removeDestination = (id: string) => api<void>('DELETE', `/destinations/${encodeURIComponent(id)}`);

export const getCostSettings = () => api<{ settings: CostSettings; defaults: CostSettings }>('GET', '/costs');

export const saveCostSettings = (settings: CostSettings) => api<CostSettings>('PUT', '/costs', settings);

export const listDuplicates = () => api<{ aId: string; bId: string; score: number; reasons: string[] }[]>('GET', '/listings/duplicates');

export const mergeListings = (keepId: string, mergeId: string) => api<Listing>('POST', '/listings/merge', { keepId, mergeId });

export const splitListing = (id: string) => api<void>('POST', '/listings/unmerge', { id });

export const markDifferent = (aId: string, bId: string) => api<void>('POST', '/listings/different', { aId, bId });
