import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Destination } from '../models/listing.model';

const BASE_URL = '/api/destinations';

/** Adding or removing a destination recomputes every listing's commutes on the server before answering. */
@Injectable({ providedIn: 'root' })
export class DestinationsService {
  constructor(private readonly http: HttpClient) { }

  list(): Promise<Destination[]> {
    return firstValueFrom(this.http.get<Destination[]>(BASE_URL));
  }

  add(label: string, address: string): Promise<Destination> {
    return firstValueFrom(this.http.post<Destination>(BASE_URL, { label, address }));
  }

  remove(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${BASE_URL}/${id}`));
  }
}
