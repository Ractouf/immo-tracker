import { Location } from '@angular/common';
import { AfterViewInit, Component, DestroyRef, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Card } from '../shared/card/card';
import { fillFilterValues, listingAttributes } from '../shared/constants/listing-attributes';
import { PATHS } from '../shared/constants/paths';
import { VISIT_STAGES, visitStageIndex } from '../shared/constants/visit-stages';
import { FilterBar } from '../shared/filter-bar/filter-bar';
import { Listing, VisitStage } from '../shared/models/listing.model';
import { PageHeader } from '../shared/page-header/page-header';
import { ListingsStore } from '../shared/services/listings-store.service';

@Component({
  selector: 'app-visits-page',
  imports: [Card, FilterBar, PageHeader],
  templateUrl: './visits-page.html',
})
export class VisitsPage implements OnInit, AfterViewInit {
  @ViewChild(FilterBar) filterBar!: FilterBar;

  readonly attributes = listingAttributes();

  listings: Listing[] = [];
  filtered: Listing[] = [];
  sections: { label: string; items: Listing[] }[] = [];

  constructor(
    readonly store: ListingsStore,
    private readonly location: Location,
    private readonly destroyRef: DestroyRef,
  ) { }

  ngOnInit(): void {
    this.store.changes.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh());
    void this.store.loadAll();
  }

  ngAfterViewInit(): void {
    const popState = this.location.subscribe(() => this.applyUrl());
    this.destroyRef.onDestroy(() => popState.unsubscribe());
    Promise.resolve().then(() => this.applyUrl());
  }

  onFiltered(listings: Listing[]): void {
    this.filtered = listings;
    const sorted = sortVisits(listings);
    this.sections = VISIT_STAGES.map((s) => ({ label: s.label, items: sorted.filter((l) => l.visit?.stage === s.id) })).filter((s) => s.items.length);
    const query = this.filterBar.toParams(this.attributes).toString();
    if (!this.location.isCurrentPathEqualTo(PATHS.visits, query)) this.location.replaceState(PATHS.visits, query);
  }

  get emptyMessage(): string | null {
    if (this.filtered.length) return null;
    return this.listings.length ? 'Aucune annonce ne correspond à cette recherche.' : 'Aucune visite suivie. Clique sur ☆ sur une annonce Oui ou Peut-être pour la suivre ici.';
  }

  private applyUrl(): void {
    this.filterBar.readParams(new URLSearchParams(this.location.path().split('?')[1] ?? ''), this.attributes);
    this.refresh();
  }

  private refresh(): void {
    const all = this.store.visibleAll();
    fillFilterValues(this.attributes, all);
    this.listings = all.filter((l) => l.visit);
    this.filterBar?.refresh(this.listings, this.attributes);
  }
}

function sortVisits(listings: Listing[]): Listing[] {
  const stage = (l: Listing) => visitStageIndex(l.visit?.stage as VisitStage | undefined);
  return [...listings].sort((a, b) => stage(a) - stage(b) || (a.visit?.at ?? '￿').localeCompare(b.visit?.at ?? '￿'));
}
