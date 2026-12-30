import type { ListingSource } from '../../listings/listing.type';

export const listingId = (source: ListingSource, sourceId: string | number) => `${source}-${sourceId}`;

export const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
export const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

export const shortDescription = (text: unknown): string | null => (typeof text === 'string' && text.trim() ? text.trim().slice(0, 2000) : null);

export const BROWSER_USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
