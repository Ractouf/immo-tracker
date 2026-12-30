import { LISTING_SORTS, SortDirection, sortBy } from '@common/listing-sort.helper';
import { Listing } from '../models/listing.model';

export type { SortDirection };
export type ListingSortField = 'recent' | keyof typeof LISTING_SORTS | 'history' | 'suggestions';

export const LISTING_SORT_FIELDS: { id: ListingSortField; value: string; defaultDirection: SortDirection }[] = [
  { id: 'recent', value: 'Mise à jour', defaultDirection: -1 },
  { id: 'price', value: 'Prix', defaultDirection: LISTING_SORTS.price.defaultDirection },
  { id: 'trueCost', value: 'Coût réel', defaultDirection: LISTING_SORTS.trueCost.defaultDirection },
  { id: 'pricePerSqm', value: 'Prix au m²', defaultDirection: LISTING_SORTS.pricePerSqm.defaultDirection },
  { id: 'surface', value: 'Surface', defaultDirection: LISTING_SORTS.surface.defaultDirection },
  { id: 'peb', value: 'PEB', defaultDirection: LISTING_SORTS.peb.defaultDirection },
  { id: 'priceDrop', value: 'Baisse de prix', defaultDirection: LISTING_SORTS.priceDrop.defaultDirection },
  { id: 'firstSeen', value: 'Première apparition', defaultDirection: LISTING_SORTS.firstSeen.defaultDirection },
  { id: 'history', value: 'Historique', defaultDirection: -1 },
  { id: 'suggestions', value: 'Suggestions de fusion', defaultDirection: -1 },
];

const APP_SORT_KEYS = {
  history: (l: Listing) => l.groupHistory?.length ?? 0,
  suggestions: (l: Listing) => (l.bestSuggestionScore === undefined ? null : l.bestSuggestionScore + (l.suggestionCount ?? 0) / 10),
};

export function sortListings(listings: Listing[], field: ListingSortField, direction: SortDirection): Listing[] {
  if (field === 'recent') return direction === -1 ? listings : [...listings].reverse();
  return sortBy(listings, field === 'history' || field === 'suggestions' ? APP_SORT_KEYS[field] : LISTING_SORTS[field].key, direction);
}
