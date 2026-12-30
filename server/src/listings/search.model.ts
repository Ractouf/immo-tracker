import { BadRequestException } from '@nestjs/common';
import type { ListingTransaction } from './listing.model';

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

const PROPERTY_TYPES: SearchPropertyType[] = ['house', 'apartment', 'house-and-apartment', 'apartment-block'];
const TRANSACTIONS: ListingTransaction[] = ['for-sale', 'for-rent'];

export function parseSearch(id: string, raw: any): ListingSearch {
  const name = typeof raw?.name === 'string' ? raw.name.trim() : '';
  if (!name) throw new BadRequestException('Recherche sans nom');
  if (!TRANSACTIONS.includes(raw.transaction)) throw new BadRequestException(`Transaction invalide : ${raw.transaction}`);
  if (!PROPERTY_TYPES.includes(raw.propertyType)) throw new BadRequestException(`Type de bien invalide : ${raw.propertyType}`);

  const postalCodes = Array.isArray(raw.postalCodes) ? raw.postalCodes.map(String) : [];
  if (postalCodes.length === 0 || postalCodes.some((code: string) => !/^\d{4}$/.test(code))) {
    throw new BadRequestException('Codes postaux invalides');
  }

  return {
    id,
    name,
    active: raw.active !== false,
    sources: Array.isArray(raw.sources) ? raw.sources.map(String) : undefined,
    transaction: raw.transaction,
    propertyType: raw.propertyType,
    postalCodes,
    minPrice: toNumberOrNull(raw.minPrice),
    maxPrice: toNumberOrNull(raw.maxPrice),
    minBedroomCount: toNumberOrNull(raw.minBedroomCount),
  };
}

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) throw new BadRequestException(`Valeur numérique invalide : ${value}`);
  return num;
}
