import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Subject, firstValueFrom } from 'rxjs';
import { ListingSearch } from '../models/search.model';
import { readStorage } from '../utils/storage';

const BASE_URL = '/api/searches';
const BROWSER_KEY = 'immo-tracker.immoweb-searches';

@Injectable({ providedIn: 'root' })
export class SearchesService {
  readonly changes = new Subject<void>();
  searches: ListingSearch[] = [];

  constructor(private readonly http: HttpClient) { }

  async load(): Promise<void> {
    const saved = await firstValueFrom(this.http.get<ListingSearch[]>(BASE_URL));
    const fromBrowser = (readStorage<ListingSearch[]>(BROWSER_KEY) ?? []).filter((s) => !saved.some((o) => o.id === s.id));
    const moved: ListingSearch[] = [];
    for (const search of fromBrowser) moved.push(await this.put({ ...search, transaction: search.transaction ?? 'for-sale' }));
    localStorage.removeItem(BROWSER_KEY);
    this.searches = [...saved, ...moved];
    this.changes.next();
  }

  save(search: ListingSearch): void {
    const index = this.searches.findIndex((s) => s.id === search.id);
    this.searches = index === -1 ? [...this.searches, search] : this.searches.map((s, i) => (i === index ? search : s));
    this.changes.next();
    this.put(search).catch(() => this.load());
  }

  remove(id: string): void {
    this.searches = this.searches.filter((s) => s.id !== id);
    this.changes.next();
    firstValueFrom(this.http.delete<void>(`${BASE_URL}/${encodeURIComponent(id)}`)).catch(() => this.load());
  }

  setActive(id: string, active: boolean): void {
    const search = this.searches.find((s) => s.id === id);
    if (search) this.save({ ...search, active });
  }

  get active(): ListingSearch[] {
    return this.searches.filter((s) => s.active);
  }

  get inactive(): ListingSearch[] {
    return this.searches.filter((s) => !s.active);
  }

  private put(search: ListingSearch): Promise<ListingSearch> {
    return firstValueFrom(this.http.put<ListingSearch>(`${BASE_URL}/${encodeURIComponent(search.id)}`, search));
  }
}
