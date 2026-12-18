import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface Source {
  id: string;
  label: string;
}

@Injectable({ providedIn: 'root' })
export class SourcesService {
  sources: Source[] = [];

  constructor(private readonly http: HttpClient) { }

  get ids(): string[] {
    return this.sources.map((s) => s.id);
  }

  label(id: string): string {
    return this.sources.find((s) => s.id === id)?.label ?? id;
  }

  readonly labelOf = (id: string): string => this.label(id);

  async load(): Promise<void> {
    try {
      this.sources = await firstValueFrom(this.http.get<Source[]>('/api/sources'));
    } catch {
      this.sources = [];
    }
  }
}
