import { Component, DestroyRef, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Badge } from '../shared/badge/badge';
import { Card, CardMode } from '../shared/card/card';
import { EmptyState } from '../shared/empty-state/empty-state';
import { Listing } from '../shared/models/listing.model';
import { PageHeader } from '../shared/page-header/page-header';
import { ListingsService } from '../shared/services/listings.service';
import { DuplicatePair, ListingsStore } from '../shared/services/listings-store.service';

@Component({
  selector: 'app-duplicates-page',
  imports: [Badge, Card, EmptyState, PageHeader],
  templateUrl: './duplicates-page.html',
})
export class DuplicatesPage implements OnInit {
  pairs: DuplicatePair[] = [];
  busy = false;

  constructor(
    readonly store: ListingsStore,
    private readonly listingsService: ListingsService,
    private readonly destroyRef: DestroyRef,
  ) { }

  ngOnInit(): void {
    this.store.changes.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh());
    void this.store.loadAll();
  }

  modeOf(listing: Listing): CardMode {
    return listing.removedAt ? 'removed' : listing.status;
  }

  merge(pair: DuplicatePair): Promise<void> {
    return this.resolve(pair, () => this.listingsService.merge(pair.a.id, pair.b.id));
  }

  markDifferent(pair: DuplicatePair): Promise<void> {
    return this.resolve(pair, () => this.listingsService.markDifferent(pair.a.id, pair.b.id));
  }

  private async resolve(pair: DuplicatePair, action: () => Promise<unknown>): Promise<void> {
    this.busy = true;
    this.pairs = this.pairs.filter((p) => p !== pair);
    try {
      await action();
    } finally {
      await this.store.loadAll();
      this.busy = false;
    }
  }

  private refresh(): void {
    const visible = new Set(this.store.visibleAll().map((l) => l.id));
    this.pairs = this.store.duplicates.filter((p) => visible.has(p.a.id) || visible.has(p.b.id));
  }
}
