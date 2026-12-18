import { Location } from '@angular/common';
import { AfterViewInit, Component, DestroyRef, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fillFilterValues, listingAttributes, statusAttribute } from '../shared/constants/listing-attributes';
import { PATHS } from '../shared/constants/paths';
import { FilterBar } from '../shared/filter-bar/filter-bar';
import { Listing } from '../shared/models/listing.model';
import { PageHeader } from '../shared/page-header/page-header';
import { ListingsStore } from '../shared/services/listings-store.service';
import { MapView } from './map';

@Component({
  selector: 'app-map-page',
  imports: [FilterBar, MapView, PageHeader],
  templateUrl: './map-page.html',
  host: { class: 'flex h-full flex-col' },
})
export class MapPage implements OnInit, AfterViewInit {
  @ViewChild(FilterBar) filterBar!: FilterBar;

  readonly attributes = [...listingAttributes(), statusAttribute()];

  listings: Listing[] = [];
  filtered: Listing[] = [];
  mapItems: Listing[] = [];
  focusId: string | null = null;
  focusRoute: string | null = null;
  drawingZone = false;

  constructor(
    readonly store: ListingsStore,
    private readonly location: Location,
    private readonly destroyRef: DestroyRef,
  ) { }

  ngOnInit(): void {
    const params = new URLSearchParams(this.location.path().split('?')[1] ?? '');
    this.focusId = params.get('focus');
    this.focusRoute = params.get('route');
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
    const wantedStatuses = [this.filterBar.filtersComponent.filters['status']?.value ?? []].flat();
    this.mapItems = listings.filter(
      (l) => l.id === this.focusId || (l.removedAt ? wantedStatuses.includes('removed') : l.status !== 'non' || wantedStatuses.includes('non')),
    );
    const query = this.filterBar.toParams(this.attributes).toString();
    if (!this.location.isCurrentPathEqualTo(PATHS.map, query)) this.location.replaceState(PATHS.map, query);
  }

  setZone(zone: string | null): void {
    const filters = this.filterBar.filtersComponent;
    const { zone: _, ...rest } = filters.filters;
    filters.filters = zone ? { ...rest, zone: { value: zone, label: 'Zone' } } : rest;
    this.refresh();
  }

  get zone(): string | null {
    return this.filterBar?.filtersComponent.filters['zone']?.value ?? null;
  }

  private applyUrl(): void {
    const params = new URLSearchParams(this.location.path().split('?')[1] ?? '');
    this.focusId = params.get('focus') ?? this.focusId;
    this.focusRoute = params.get('route') ?? this.focusRoute;
    this.drawingZone = false;
    this.filterBar.readParams(params, this.attributes);
    this.refresh();
  }

  private refresh(): void {
    this.listings = this.store.visibleAll();
    fillFilterValues(this.attributes, this.listings);
    this.filterBar?.refresh(this.listings, this.attributes);
  }
}
