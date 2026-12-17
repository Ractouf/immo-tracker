import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ListingSearch } from '../models/search.model';
import { AdSnapshot, Listing, MergesOverview, ListingStatus, SyncSummary, VisitPatch } from '../models/listing.model';

const BASE_URL = '/api/listings';

@Injectable({ providedIn: 'root' })
export class ListingsService {
  constructor(private readonly http: HttpClient) { }

  sync(searches: ListingSearch[]): Promise<SyncSummary> {
    return firstValueFrom(this.http.post<SyncSummary>(`${BASE_URL}/sync`, { searches }));
  }

  findByStatus(status: ListingStatus): Promise<Listing[]> {
    return firstValueFrom(this.http.get<Listing[]>(BASE_URL, { params: { status } }));
  }

  findRemoved(): Promise<Listing[]> {
    return firstValueFrom(this.http.get<Listing[]>(BASE_URL, { params: { removed: 'true' } }));
  }

  update(
    id: string,
    patch: {
      status?: ListingStatus;
      toVisit?: boolean;
      visit?: VisitPatch | null;
      ownerNote?: string | null;
      /** You judged it yourself; false puts it back in the Découvrir deck. */
      reviewed?: boolean;
    },
  ): Promise<Listing> {
    return firstValueFrom(this.http.patch<Listing>(`${BASE_URL}/${encodeURIComponent(id)}`, patch));
  }

  /** The listing and the kept copy of each of its ads (one per site it was seen on). */
  page(id: string): Promise<{ listing: Listing; ads: AdSnapshot[] }> {
    return firstValueFrom(this.http.get<{ listing: Listing; ads: AdSnapshot[] }>(`${BASE_URL}/${encodeURIComponent(id)}/page`));
  }

  merge(keepId: string, mergeId: string): Promise<Listing> {
    return firstValueFrom(this.http.post<Listing>(`${BASE_URL}/merge`, { keepId, mergeId }));
  }

  /** The Doublons page: sure and likely duplicates, and merge groups holding several flats. */
  merges(): Promise<MergesOverview> {
    return firstValueFrom(this.http.get<MergesOverview>(`${BASE_URL}/merges`));
  }

  /** These two are different flats: never suggested or merged together again. */
  notSame(a: string, b: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${BASE_URL}/merges/not-same`, { a, b }));
  }

  mergeSure(): Promise<{ merged: number }> {
    return firstValueFrom(this.http.post<{ merged: number }>(`${BASE_URL}/merges/sure`, {}));
  }

  unmerge(id: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${BASE_URL}/unmerge`, { id }));
  }
}
