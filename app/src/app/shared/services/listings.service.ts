import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ListingSearch } from '../models/search.model';
import { Listing, ListingAddress, ListingAnswers, ListingStatus, PublicSaleInput, SyncSummary, VisitPatch } from '../models/listing.model';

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
      visit?: VisitPatch;
      ownerNote?: string | null;
      reviewed?: boolean;
      address?: ListingAddress;
      publicSale?: PublicSaleInput;
      answers?: ListingAnswers;
    },
  ): Promise<Listing> {
    return firstValueFrom(this.http.patch<Listing>(`${BASE_URL}/${encodeURIComponent(id)}`, patch));
  }

  merge(keepId: string, mergeId: string): Promise<Listing> {
    return firstValueFrom(this.http.post<Listing>(`${BASE_URL}/merge`, { keepId, mergeId }));
  }

  markDifferent(aId: string, bId: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${BASE_URL}/different`, { aId, bId }));
  }

  unmerge(id: string): Promise<void> {
    return firstValueFrom(this.http.post<void>(`${BASE_URL}/unmerge`, { id }));
  }
}
