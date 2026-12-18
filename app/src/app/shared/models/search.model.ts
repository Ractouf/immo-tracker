import { formatPrice } from '../pipes/price.pipe';

export type SearchPropertyType = 'house' | 'apartment' | 'house-and-apartment' | 'apartment-block';
export type ListingTransaction = 'for-sale' | 'for-rent';

export interface ListingSearch {
  id: string;
  name: string;
  active: boolean;
  sources?: string[];
  transaction: ListingTransaction;
  propertyType: SearchPropertyType;
  postalCodes: string[];
  minPrice: number | null;
  maxPrice: number | null;
  minBedroomCount: number | null;
}

export const PROPERTY_TYPE_OPTIONS: { id: SearchPropertyType; value: string }[] = [
  { id: 'house', value: 'Maison' },
  { id: 'apartment', value: 'Appartement' },
  { id: 'house-and-apartment', value: 'Maison & appartement' },
  { id: 'apartment-block', value: 'Immeuble de rapport' },
];

export const TRANSACTION_OPTIONS: { id: ListingTransaction; value: string }[] = [
  { id: 'for-rent', value: 'À louer' },
  { id: 'for-sale', value: 'À vendre' },
];

export function searchSummary(search: ListingSearch, locale: string): string {
  const perMonth = search.transaction === 'for-rent' ? '/mois' : '';
  const format = (n: number) => formatPrice(n, locale) + perMonth;
  const parts = [
    TRANSACTION_OPTIONS.find((o) => o.id === search.transaction)?.value ?? search.transaction,
    PROPERTY_TYPE_OPTIONS.find((o) => o.id === search.propertyType)?.value ?? search.propertyType,
    search.postalCodes.join(', '),
  ];
  if (search.minPrice !== null && search.maxPrice !== null) parts.push(`${format(search.minPrice)} – ${format(search.maxPrice)}`);
  else if (search.minPrice !== null) parts.push(`≥ ${format(search.minPrice)}`);
  else if (search.maxPrice !== null) parts.push(`≤ ${format(search.maxPrice)}`);
  if (search.minBedroomCount !== null) parts.push(`${search.minBedroomCount}+ ch.`);
  return parts.join(' · ');
}
