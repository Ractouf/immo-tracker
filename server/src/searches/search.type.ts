import type { ListingTransaction } from '../listings/listing.type';

export const SEARCH_PROPERTY_TYPES = ['house', 'apartment', 'house-and-apartment', 'apartment-block'] as const;

export type SearchPropertyType = (typeof SEARCH_PROPERTY_TYPES)[number];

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
