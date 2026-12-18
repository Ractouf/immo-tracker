import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ChecklistTemplateItem, Listing } from '../models/listing.model';

const BASE_URL = '/api/checklist';

export const TRANSACTION_ITEMS: { id: ChecklistTemplateItem['transaction']; value: string }[] = [
  { id: 'all', value: 'Location et achat' },
  { id: 'for-rent', value: 'Location' },
  { id: 'for-sale', value: 'Achat' },
];

export const KIND_ITEMS: { id: ChecklistTemplateItem['kind']; value: string }[] = [
  { id: 'all', value: 'Maison et appartement' },
  { id: 'house', value: 'Maison' },
  { id: 'apartment', value: 'Appartement' },
];

export function appliesTo(item: ChecklistTemplateItem, listing: Pick<Listing, 'transaction' | 'propertyType'>): boolean {
  const kind = listing.propertyType?.startsWith('APARTMENT') ? 'apartment' : 'house';
  return (item.transaction === 'all' || item.transaction === (listing.transaction ?? 'for-sale')) && (item.kind === 'all' || item.kind === kind);
}

@Injectable({ providedIn: 'root' })
export class ChecklistService {
  constructor(private readonly http: HttpClient) { }

  list(): Promise<ChecklistTemplateItem[]> {
    return firstValueFrom(this.http.get<ChecklistTemplateItem[]>(BASE_URL));
  }

  save(item: Omit<ChecklistTemplateItem, 'id'> & { id?: string }): Promise<ChecklistTemplateItem> {
    return firstValueFrom(item.id ? this.http.put<ChecklistTemplateItem>(`${BASE_URL}/${item.id}`, item) : this.http.post<ChecklistTemplateItem>(BASE_URL, item));
  }

  remove(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${BASE_URL}/${id}`));
  }
}
