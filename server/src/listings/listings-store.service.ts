import { Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import { join } from 'path';
import { Listing } from './listing.type';
import { hasLegacyChecklist, upgradeVisit } from './helpers/visits.helper';

const DATA_DIR = join(__dirname, '..', '..', 'data');
const DATA_FILE = join(DATA_DIR, 'listings.json');

@Injectable()
export class ListingsStoreService {
  private queue: Promise<unknown> = Promise.resolve();

  readAll(): Promise<Listing[]> {
    return this.enqueue(() => this.read());
  }

  update<T>(change: (all: Listing[]) => T): Promise<T> {
    return this.enqueue(async () => {
      const all = await this.read();
      const result = change(all);
      await this.write(all);
      return result;
    });
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async read(): Promise<Listing[]> {
    await fs.mkdir(DATA_DIR, { recursive: true });
    try {
      const raw = await fs.readFile(DATA_FILE, 'utf-8');
      const listings = JSON.parse(raw) as (Listing | LegacyListing)[];
      if (!listings.some(isLegacy)) return listings as Listing[];
      const upgraded = listings.map(upgrade);
      await this.write(upgraded);
      return upgraded;
    } catch (error: any) {
      if (error.code !== 'ENOENT') throw error;
      await this.write([]);
      return [];
    }
  }

  private async write(listings: Listing[]): Promise<void> {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(DATA_FILE, JSON.stringify(listings, null, 2), 'utf-8');
  }
}

type LegacyListing = Omit<Listing, 'id' | 'source' | 'sourceId' | 'groupId'> & { immowebId: number; groupId?: number };

const isLegacy = (l: Listing | LegacyListing): boolean => !('id' in l) || !l.transaction || (!!l.visit && (!('appointments' in l.visit) || hasLegacyChecklist(l.visit)));

function upgrade(l: Listing | LegacyListing): Listing {
  const listing = 'id' in l ? l : fromImmowebId(l);
  return { ...listing, transaction: listing.transaction ?? 'for-sale', visit: listing.visit && upgradeVisit(listing.visit) };
}

function fromImmowebId({ immowebId, groupId, ...rest }: LegacyListing): Listing {
  return { ...rest, id: `immoweb-${immowebId}`, source: 'immoweb', sourceId: String(immowebId), groupId: `immoweb-${groupId ?? immowebId}` };
}
