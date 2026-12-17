import type { ListingSearch } from '../listings/search.model';
import type { FetchedDetails, FetchedListing, ListingSource } from '../listings/listing.model';

export interface SearchResult {
  listings: FetchedListing[];
  /** False when some results are missing, so removals aren't inferred from this run. */
  complete: boolean;
  /** The site didn't answer for some or all pages: sync tells you. */
  failed?: boolean;
}

/** One listing site. Every site maps its data onto the same Listing fields and vocabulary. */
export interface SourceAdapter {
  readonly source: ListingSource;
  search(search: ListingSearch): Promise<SearchResult>;
  /** The ad's details, or null when the ad is gone. */
  fetchDetails(url: string, price: number | null): Promise<FetchedDetails | null>;
  /** The whole ad for reading (description included), for Claude's triage. */
  fetchRaw(url: string): Promise<Record<string, unknown> | { gone: true }>;
  isGone(url: string): Promise<boolean>;
}

/** Nest injection token for the list of adapters. */
export const SOURCE_ADAPTERS = Symbol('SOURCE_ADAPTERS');

export const listingId = (source: ListingSource, sourceId: string | number) => `${source}-${sourceId}`;

export const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
export const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

export const BROWSER_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
