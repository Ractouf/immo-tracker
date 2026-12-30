import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ContactProfile } from '../models/listing.model';

const BASE_URL = '/api/contact-profile';

@Injectable({ providedIn: 'root' })
export class ContactService {
  constructor(private readonly http: HttpClient) { }

  get(): Promise<ContactProfile> {
    return firstValueFrom(this.http.get<ContactProfile>(BASE_URL));
  }

  save(profile: ContactProfile): Promise<ContactProfile> {
    return firstValueFrom(this.http.put<ContactProfile>(BASE_URL, profile));
  }
}
