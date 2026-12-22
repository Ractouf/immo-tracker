import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CommuteMode, Destination, TransitJourney } from '../../shared/models/listing.model';

const BASE_URL = '/api/destinations';

export type Place = Pick<Destination, 'address' | 'lat' | 'lon'>;

export type AddressMatch = Place & { street: string | null; houseNumber: string | null; postalCode: string | null };

export const COMMUTE_MODE_ITEMS: { id: CommuteMode; value: string; icon: string }[] = [
  { id: 'transit', value: 'Transports', icon: 'train-subway' },
  { id: 'bike', value: 'Vélo', icon: 'bicycle' },
  { id: 'car', value: 'Voiture', icon: 'car' },
];

@Injectable({ providedIn: 'root' })
export class DestinationsService {
  private cached?: Promise<Destination[]>;

  constructor(private readonly http: HttpClient) { }

  list(): Promise<Destination[]> {
    this.cached = firstValueFrom(this.http.get<Destination[]>(BASE_URL));
    return this.cached;
  }

  all(): Promise<Destination[]> {
    return this.cached ?? this.list();
  }

  journey(id: string, lat: number, lon: number): Promise<TransitJourney | null> {
    return firstValueFrom(this.http.get<TransitJourney | null>(`${BASE_URL}/${id}/journey`, { params: { lat, lon } }));
  }

  search(query: string): Promise<AddressMatch[]> {
    return firstValueFrom(this.http.get<AddressMatch[]>(`${BASE_URL}/search`, { params: { q: query } }));
  }

  add(destination: Omit<Destination, 'id'>): Promise<Destination> {
    return firstValueFrom(this.http.post<Destination>(BASE_URL, destination));
  }

  update({ id, ...destination }: Destination): Promise<Destination> {
    return firstValueFrom(this.http.put<Destination>(`${BASE_URL}/${id}`, destination));
  }

  remove(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${BASE_URL}/${id}`));
  }
}
