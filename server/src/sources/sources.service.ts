import { BadRequestException } from '@nestjs/common';
import { ImmovlanService } from './immovlan.service';
import { ImmowebService } from './immoweb.service';
import type { SourceAdapter } from './source.type';

export const SOURCES = [ImmowebService, ImmovlanService] as const;

export type ListingSource = InstanceType<(typeof SOURCES)[number]>['source'];

export class SourcesService {
  private readonly byId: Map<string, SourceAdapter>;

  constructor(adapters: SourceAdapter[]) {
    this.byId = new Map(adapters.map((adapter) => [adapter.source, adapter]));
  }

  get all(): SourceAdapter[] {
    return [...this.byId.values()];
  }

  list(): { id: ListingSource; label: string }[] {
    return this.all.map((adapter) => ({ id: adapter.source, label: adapter.label }));
  }

  find(source: string): SourceAdapter | undefined {
    return this.byId.get(source);
  }

  of(source: string): SourceAdapter {
    const adapter = this.byId.get(source);
    if (!adapter) throw new Error(`No source ${source}`);
    return adapter;
  }

  label(source: string): string {
    return this.byId.get(source)?.label ?? source;
  }

  pick(ids: unknown): SourceAdapter[] {
    if (ids === undefined) return this.all;
    if (!Array.isArray(ids) || ids.length === 0) throw new BadRequestException('Aucun site choisi');
    const unknown = ids.filter((id) => !this.byId.has(id));
    if (unknown.length) throw new BadRequestException(`Site inconnu : ${unknown.join(', ')}`);
    return this.all.filter((adapter) => ids.includes(adapter.source));
  }
}
