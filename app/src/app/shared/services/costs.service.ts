import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CostSettings } from '../models/listing.model';

const BASE_URL = '/api/costs';

/** The prices the true monthly cost is estimated with. Listings are costed by the server when they're read. */
@Injectable({ providedIn: 'root' })
export class CostsService {
  constructor(private readonly http: HttpClient) { }

  get(): Promise<{ settings: CostSettings; defaults: CostSettings }> {
    return firstValueFrom(this.http.get<{ settings: CostSettings; defaults: CostSettings }>(BASE_URL));
  }

  save(settings: CostSettings): Promise<CostSettings> {
    return firstValueFrom(this.http.put<CostSettings>(BASE_URL, settings));
  }
}
