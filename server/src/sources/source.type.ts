import type { ListingSearch } from '../searches/search.type';
import type { FetchedDetails, FetchedListing, ListingSource, RemovedReason } from '../listings/listing.type';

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
