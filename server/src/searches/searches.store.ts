import { Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import { join } from 'path';
import { ListingSearch, parseSearch } from '../listings/search.model';

const FILE = join(__dirname, '..', '..', 'data', 'searches.json');

@Injectable()
export class SearchesStore {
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
