import { Injectable } from '@angular/core';
import { readStorage, writeStorage } from '../utils/storage';

const KEY = 'compare';

@Injectable({ providedIn: 'root' })
export class CompareService {
  readonly max = 4;
  ids: string[] = readStorage<string[]>(KEY) ?? [];

  get full(): boolean {
    return this.ids.length >= this.max;
  }

  has(id: string): boolean {
    return this.ids.includes(id);
  }

  toggle(id: string): void {
    if (!this.has(id) && this.full) return;
    this.save(this.has(id) ? this.ids.filter((i) => i !== id) : [...this.ids, id]);
  }

  clear(): void {
    this.save([]);
  }

  private save(ids: string[]): void {
    this.ids = ids;
    writeStorage(KEY, ids);
  }
}
