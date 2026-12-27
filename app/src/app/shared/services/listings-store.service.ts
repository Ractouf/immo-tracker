import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { LISTING_CATEGORIES, ListingCategory } from '../constants/listing-statuses';
import { PATHS } from '../constants/paths';
import { Listing, ListingStatus } from '../models/listing.model';
import { isOtherProperty, suggestMatches } from '@merge-match';
import { ListingsService } from './listings.service';
import { SearchesService } from './searches.service';

export interface DuplicatePair {
  a: Listing;
  b: Listing;
  score: number;
  reasons: string[];
}

const EMPTY_LISTS = (): Record<ListingCategory, Listing[]> => ({ pending: [], oui: [], peutetre: [], non: [], removed: [] });

@Injectable({ providedIn: 'root' })
export class ListingsStore {
  lists = EMPTY_LISTS();
  loading = false;
  readonly changes = new Subject<void>();

  duplicates: DuplicatePair[] = [];
  mergeSource: Listing | null = null;
  mergeCandidates: Listing[] = [];
  detail: { listing: Listing; canUnlink: boolean } | null = null;
  contact: Listing | null = null;
  answersFor: Listing | null = null;

  constructor(
    private readonly listingsService: ListingsService,
    private readonly searchesService: SearchesService,
  ) { }

  get all(): Listing[] {
    return Object.values(this.lists).flat();
  }

  visible(listings: Listing[]): Listing[] {
    const activeSearchIds = new Set(this.searchesService.active.map((s) => s.id));
    return listings.filter((l) => !l.searchIds?.length || l.searchIds.some((id) => activeSearchIds.has(id)));
  }

  visibleAll(): Listing[] {
    return this.visible(LISTING_CATEGORIES.flatMap((category) => this.lists[category]));
  }

  async loadAll(): Promise<void> {
    this.loading = this.all.length === 0;
    try {
      const loaded = await Promise.all(
        LISTING_CATEGORIES.map((category) => (category === 'removed' ? this.listingsService.findRemoved() : this.listingsService.findByStatus(category))),
      );
      this.lists = Object.fromEntries(LISTING_CATEGORIES.map((category, index) => [category, loaded[index]])) as Record<ListingCategory, Listing[]>;
      this.countSuggestions();
    } finally {
      this.loading = false;
      this.changes.next();
    }
  }

  async judge(listing: Listing, status: ListingStatus, reviewed = true): Promise<void> {
    const current = this.all.find((l) => l.id === listing.id) ?? listing;
    const reviewedAt = reviewed ? (current.reviewedAt && !listing.reviewedAt ? current.reviewedAt : new Date().toISOString()) : null;
    this.lists[current.status] = this.lists[current.status].filter((l) => l.id !== listing.id);
    this.lists[status] = [{ ...current, status, reviewedAt }, ...this.lists[status]];
    this.changes.next();

    try {
      await this.listingsService.update(listing.id, { status, reviewed });
    } catch {
      await this.loadAll();
    }
  }

  async update(listing: Listing, patch: Parameters<ListingsService['update']>[1]): Promise<void> {
    try {
      const updated = await this.listingsService.update(listing.id, patch);
      for (const list of Object.values(this.lists)) {
        const index = list.findIndex((l) => l.id === listing.id);
        if (index !== -1) list[index] = { ...list[index], ...updated };
      }
      this.changes.next();
    } catch {
      await this.loadAll();
    }
  }

  showOnMap({ listing, route }: { listing: Listing; route?: string }): void {
    const params = new URLSearchParams({ focus: listing.id, ...(route ? { route } : {}) });
    window.location.assign(`${PATHS.map}?${params}`);
  }

  openMerge(listing: Listing): void {
    this.mergeSource = listing;
    this.mergeCandidates = this.all;
  }

  openDetail(listing: Listing, canUnlink = true): void {
    this.detail = { listing, canUnlink };
  }

  openContact(listing: Listing): void {
    this.contact = listing;
  }

  openAnswers(listing: Listing): void {
    this.answersFor = listing;
  }

  async markContacted(listing: Listing): Promise<void> {
    this.contact = null;
    await this.update(listing, { visit: { stage: 'contacte' } });
  }

  async afterMerge(): Promise<void> {
    this.mergeSource = null;
    await this.loadAll();
  }

  async afterUnlink(): Promise<void> {
    this.detail = null;
    await this.loadAll();
  }

  private countSuggestions(): void {
    const all = this.all;
    const pairs = new Map<string, DuplicatePair>();
    for (const listing of all) {
      listing.agencyNames = [...new Set([listing, ...(listing.groupHistory ?? [])].map((l) => l.agencyName).filter((name): name is string => !!name))];
      const suggestions = suggestMatches(listing, all.filter((l) => isOtherProperty(listing, l)));
      listing.suggestionCount = suggestions.length;
      listing.bestSuggestionScore = suggestions[0]?.score;
      for (const { listing: other, score, reasons } of suggestions) {
        const key = [listing.groupId, other.groupId].sort().join('|');
        if ((pairs.get(key)?.score ?? -1) < score) pairs.set(key, { a: listing, b: other, score, reasons });
      }
    }
    this.duplicates = [...pairs.values()].sort((x, y) => y.score - x.score);
  }
}
