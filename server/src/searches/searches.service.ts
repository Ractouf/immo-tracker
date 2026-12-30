import { BadRequestException, Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import { join } from 'path';
import { ListingSearch, SearchPropertyType } from './search.type';
import type { ListingTransaction } from '../listings/listing.type';

const FILE = join(__dirname, '..', '..', 'data', 'searches.json');
const PROPERTY_TYPES: SearchPropertyType[] = ['house', 'apartment', 'house-and-apartment', 'apartment-block'];
const TRANSACTIONS: ListingTransaction[] = ['for-sale', 'for-rent'];

@Injectable()
export class SearchesService {
  private writes: Promise<unknown> = Promise.resolve();

  async list(): Promise<ListingSearch[]> {
    try {
      return JSON.parse(await fs.readFile(FILE, 'utf-8')) as ListingSearch[];
    } catch (error: any) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  put(id: string, value: unknown): Promise<ListingSearch> {
    const search = parseSearch(id, value);
    return this.queue(async () => {
      const all = await this.list();
      await this.save(all.some((s) => s.id === id) ? all.map((s) => (s.id === id ? search : s)) : [...all, search]);
      return search;
    });
  }

  remove(id: string): Promise<void> {
    return this.queue(async () => this.save((await this.list()).filter((s) => s.id !== id)));
  }

  private queue<T>(write: () => Promise<T>): Promise<T> {
    const run = this.writes.then(write);
    this.writes = run.catch(() => undefined);
    return run;
  }

  private async save(searches: ListingSearch[]): Promise<void> {
    await fs.mkdir(join(FILE, '..'), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(searches, null, 2), 'utf-8');
  }
}

function parseSearch(id: string, raw: any): ListingSearch {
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
