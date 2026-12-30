import type { ListingTransaction } from '../listings/listing.type';

export type SearchPropertyType = 'house' | 'apartment' | 'house-and-apartment' | 'apartment-block';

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
