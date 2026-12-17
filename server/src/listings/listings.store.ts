import { Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import { join } from 'path';
import { Listing } from './listing.model';

const DATA_DIR = join(__dirname, '..', '..', 'data');
const DATA_FILE = join(DATA_DIR, 'listings.json');

@Injectable()
export class ListingsStore {
  private queue: Promise<unknown> = Promise.resolve();

  readAll(): Promise<Listing[]> {
    return this.enqueue(() => this.read());
  }

  /** Reads, lets `change` edit the array in place, and saves: one at a time, so no change is lost to another. */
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
      // Files from before multi-site support key listings by Immoweb's numeric id: upgrade them once.
      const upgraded = listings.map((l) => (isLegacy(l) ? upgrade(l) : l));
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

/** A listing as stored before multi-site support. */
type LegacyListing = Omit<Listing, 'id' | 'source' | 'sourceId' | 'groupId'> & { immowebId: number; groupId?: number };

const isLegacy = (l: Listing | LegacyListing): l is LegacyListing => 'immowebId' in l && !('id' in l);

function upgrade({ immowebId, groupId, ...rest }: LegacyListing): Listing {
  return { ...rest, id: `immoweb-${immowebId}`, source: 'immoweb', sourceId: String(immowebId), groupId: `immoweb-${groupId ?? immowebId}` };
}
