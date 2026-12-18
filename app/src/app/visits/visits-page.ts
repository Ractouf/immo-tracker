import { Location } from '@angular/common';
import { AfterViewInit, Component, DestroyRef, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Card } from '../shared/card/card';
import { fillFilterValues, listingAttributes } from '../shared/constants/listing-attributes';
import { PATHS } from '../shared/constants/paths';
import { nextAppointment, visitLabel, visitProgress, visitProgressIndex } from '../shared/constants/visit-stages';
import { EmptyMessage, EmptyState } from '../shared/empty-state/empty-state';
import { FilterBar } from '../shared/filter-bar/filter-bar';
import { ChecklistTemplateItem, Listing } from '../shared/models/listing.model';
import { PageHeader } from '../shared/page-header/page-header';
import { ChecklistService } from '../shared/services/checklist.service';
import { ListingsStore } from '../shared/services/listings-store.service';
import { VisitPanel } from './visit-panel/visit-panel';

@Component({
  selector: 'app-visits-page',
  imports: [Card, EmptyState, FilterBar, PageHeader, VisitPanel],
  templateUrl: './visits-page.html',
})
export class VisitsPage implements OnInit, AfterViewInit {
  @ViewChild(FilterBar) filterBar!: FilterBar;

  readonly attributes = listingAttributes();

  listings: Listing[] = [];
  filtered: Listing[] = [];
  sections: { label: string; items: Listing[] }[] = [];
  templates: ChecklistTemplateItem[] = [];

  constructor(
    readonly store: ListingsStore,
    private readonly checklistService: ChecklistService,
    private readonly location: Location,
    private readonly destroyRef: DestroyRef,
  ) { }

  ngOnInit(): void {
    this.store.changes.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh());
    void this.store.loadAll();
    void this.checklistService.list().then((templates) => (this.templates = templates));
  }

  ngAfterViewInit(): void {
    const popState = this.location.subscribe(() => this.applyUrl());
    this.destroyRef.onDestroy(() => popState.unsubscribe());
    Promise.resolve().then(() => this.applyUrl());
  }

  onFiltered(listings: Listing[]): void {
    this.filtered = listings;
    this.sections = [];
    for (const listing of sortVisits(listings)) {
      const label = visitLabel(visitProgress(listing.visit!), listing.transaction);
      const section = this.sections.find((s) => s.label === label);
      if (section) section.items.push(listing);
      else this.sections.push({ label, items: [listing] });
    }
    const query = this.filterBar.toParams(this.attributes).toString();
    if (!this.location.isCurrentPathEqualTo(PATHS.visits, query)) this.location.replaceState(PATHS.visits, query);
  }

  get emptyMessage(): EmptyMessage | null {
    if (this.filtered.length) return null;
    return this.listings.length
      ? { icon: 'filter-circle-xmark', text: 'Aucune annonce ne correspond à cette recherche.' }
      : { icon: 'calendar-check', text: 'Aucune visite suivie. Clique sur ☆ sur une annonce pour la suivre ici.' };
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
  const progress = (l: Listing) => visitProgressIndex(visitProgress(l.visit!));
  const next = (l: Listing) => nextAppointment(l.visit!)?.at ?? '￿';
  return [...listings].sort((a, b) => progress(a) - progress(b) || next(a).localeCompare(next(b)));
}
