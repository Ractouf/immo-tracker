import type { Listing } from '../../../server/src/listings/listing.type.ts';
import { api } from '../common/api.helper.ts';

export const listDuplicates = () => api<{ aId: string; bId: string; score: number; reasons: string[] }[]>('GET', '/listings/duplicates');

export const mergeListings = (keepId: string, mergeId: string) => api<Listing>('POST', '/listings/merge', { keepId, mergeId });

export const splitListing = (id: string) => api<void>('POST', '/listings/unmerge', { id });

export const markDifferent = (aId: string, bId: string) => api<void>('POST', '/listings/different', { aId, bId });
