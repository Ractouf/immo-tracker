import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ChecklistTemplateItem } from '../models/listing.model';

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

export abstract class TemplateService {
  protected abstract readonly url: string;
  private readonly http = inject(HttpClient);

  list(): Promise<ChecklistTemplateItem[]> {
    return firstValueFrom(this.http.get<ChecklistTemplateItem[]>(this.url));
  }

  save(item: Omit<ChecklistTemplateItem, 'id'> & { id?: string }): Promise<ChecklistTemplateItem> {
    return firstValueFrom(item.id ? this.http.put<ChecklistTemplateItem>(`${this.url}/${item.id}`, item) : this.http.post<ChecklistTemplateItem>(this.url, item));
  }

  remove(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.url}/${id}`));
  }
}
