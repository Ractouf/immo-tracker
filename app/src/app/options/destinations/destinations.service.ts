import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Destination } from '../../shared/models/listing.model';

const BASE_URL = '/api/destinations';

export type Place = Pick<Destination, 'address' | 'lat' | 'lon'>;

@Injectable({ providedIn: 'root' })
export class DestinationsService {
  constructor(private readonly http: HttpClient) { }

  list(): Promise<Destination[]> {
    return firstValueFrom(this.http.get<Destination[]>(BASE_URL));
  }

  search(query: string): Promise<Place[]> {
    return firstValueFrom(this.http.get<Place[]>(`${BASE_URL}/search`, { params: { q: query } }));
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
