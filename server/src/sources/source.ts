import type { ListingSearch } from '../listings/search.model';
import type { FetchedDetails, FetchedListing, ListingSource, RemovedReason } from '../listings/listing.model';

export interface SearchResult {
  listings: FetchedListing[];
  complete: boolean;
  failed?: boolean;
}

export interface SourceAdapter {
  readonly source: ListingSource;
  readonly label: string;
  search(search: ListingSearch): Promise<SearchResult>;
  fetchDetails(url: string, price: number | null): Promise<FetchedDetails | null>;
  isGone(url: string): Promise<RemovedReason | null>;
  fetchPublicSaleUrl?(url: string): Promise<string | null>;
}

export const listingId = (source: ListingSource, sourceId: string | number) => `${source}-${sourceId}`;

export const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
export const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

export const shortDescription = (text: unknown): string | null => (typeof text === 'string' && text.trim() ? text.trim().slice(0, 2000) : null);

export const BROWSER_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
