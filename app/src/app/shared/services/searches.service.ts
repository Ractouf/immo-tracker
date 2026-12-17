import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { ListingSearch } from '../models/search.model';
import { readStorage, writeStorage } from '../utils/storage';

// Kept from when searches ran on Immoweb only, so saved searches still load.
const STORAGE_KEY = 'immo-tracker.immoweb-searches';

@Injectable({ providedIn: 'root' })
export class SearchesService {
  readonly changes = new Subject<void>();
  searches: ListingSearch[] = this.load();

  save(search: ListingSearch): void {
    const index = this.searches.findIndex((s) => s.id === search.id);
    this.searches = index === -1 ? [...this.searches, search] : this.searches.map((s, i) => (i === index ? search : s));
    this.persist();
  }

  remove(id: string): void {
    this.searches = this.searches.filter((s) => s.id !== id);
    this.persist();
  }

  setActive(id: string, active: boolean): void {
    this.searches = this.searches.map((s) => (s.id === id ? { ...s, active } : s));
    this.persist();
  }

  private persist(): void {
    this.changes.next();
    writeStorage(STORAGE_KEY, this.searches);
  }

  private load(): ListingSearch[] {
    // Searches saved before rentals existed have no transaction: they were sales. The server requires one.
    return (readStorage<ListingSearch[]>(STORAGE_KEY) ?? []).map((s) => ({ ...s, transaction: s.transaction ?? 'for-sale' }));
  }

  get active(): ListingSearch[] {
    return this.searches.filter((s) => s.active);
  }

  get inactive(): ListingSearch[] {
    return this.searches.filter((s) => !s.active);
  }
}
