import { Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import { join } from 'path';
import type { AdSnapshot } from './listing.model';

const DIR = join(__dirname, '..', '..', 'data', 'ads');

/** One file per ad, apart from listings.json: they're big and only the listing page reads them. */
@Injectable()
export class AdsStore {
  private readonly descriptions = new Map<string, string | null>();

  /** The ad's text, or null; cached, since matching duplicates reads every ad. */
  async description(id: string): Promise<string | null> {
    if (!this.descriptions.has(id)) this.descriptions.set(id, (await this.read(id))?.description ?? null);
    return this.descriptions.get(id) ?? null;
  }

  async read(id: string): Promise<AdSnapshot | null> {
    try {
      return JSON.parse(await fs.readFile(this.file(id), 'utf-8')) as AdSnapshot;
    } catch (error: any) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }

  async write(snapshot: AdSnapshot): Promise<void> {
    await fs.mkdir(DIR, { recursive: true });
    await fs.writeFile(this.file(snapshot.id), JSON.stringify(snapshot, null, 1), 'utf-8');
    this.descriptions.set(snapshot.id, snapshot.description);
  }

  private file(id: string): string {
    // Ids are "<site>-<site's id>": anything else can't name a file outside the folder.
    if (!/^[a-z]+-[\w-]+$/i.test(id)) throw new Error(`Bad listing id ${id}`);
    return join(DIR, `${id}.json`);
  }
}
