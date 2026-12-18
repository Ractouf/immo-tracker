import { Location } from '@angular/common';
import { AfterViewInit, Component, DestroyRef, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SearchModal } from './header/searches/search-modal/search-modal';
import { fillFilterValues, listingAttributes } from '../shared/constants/listing-attributes';
import { LISTING_CATEGORIES, LISTING_STATUSES } from '../shared/constants/listing-statuses';
import { PATHS } from '../shared/constants/paths';
import { SaveState } from '../shared/enums/save-state.enum';
import { FilterBar } from '../shared/filter-bar/filter-bar';
import { Listing } from '../shared/models/listing.model';
import { Paginator } from '../shared/paginator/paginator';
import { SearchService } from '../shared/search/search.service';
import { ListingsService } from '../shared/services/listings.service';
import { ListingsStore } from '../shared/services/listings-store.service';
import { SearchesService } from '../shared/services/searches.service';
import { SourcesService } from '../shared/services/sources.service';
import { LISTING_SORT_FIELDS, ListingSortField, SortDirection, sortListings } from '../shared/utils/listing-sort';
import { readStorage, writeStorage } from '../shared/utils/storage';
import { Card, CardMode } from '../shared/card/card';
import { EmptyMessage, EmptyState } from '../shared/empty-state/empty-state';
import { Header, Tab } from './header/header';
import { SwipeDecision, SwipeDeck } from './swipe-deck/swipe-deck';

const PAGE_SIZE_STORAGE_KEY = 'immo-tracker.page-size';
const SORT_STORAGE_KEY = 'immo-tracker.sort';
const FILTERS_EXPANDED_STORAGE_KEY = 'immo-tracker.filters-expanded';
const DISPLAY_STORAGE_KEY = 'immo-tracker.pending-display';
const DEFAULT_SORT: { field: ListingSortField; direction: SortDirection } = { field: 'recent', direction: -1 };

const VIEW_SLUGS = Object.fromEntries(LISTING_CATEGORIES.map((category) => [category, LISTING_STATUSES[category].slug])) as Record<Tab, string>;

type PendingDisplay = 'grid' | 'swipe';
const DISPLAYS: PendingDisplay[] = ['grid', 'swipe'];

@Component({
  selector: 'app-listings',
  standalone: true,
  imports: [Card, EmptyState, SearchModal, Header, FilterBar, Paginator, SwipeDeck],
  templateUrl: './listings.html',
})
export class Listings implements OnInit, AfterViewInit {
  @ViewChild(FilterBar) filterBar?: FilterBar;

  readonly pageSizeOptions = [48, 102, 150];
  readonly tabCounts: Record<Tab, number> = { pending: 0, oui: 0, peutetre: 0, non: 0, removed: 0 };
  readonly attributes = listingAttributes();

  readonly tabUrl = (tab: Tab): string => {
    const params = new URLSearchParams(this.location.path().split('?')[1] ?? '');
    params.delete('page');
    params.delete('display');
    return this.joinUrl(`${PATHS.listings}/${VIEW_SLUGS[tab]}`, params);
  };

  readonly pageUrl = (page: number): string => {
    const [path, query = ''] = this.location.path().split('?');
    const params = new URLSearchParams(query);
    if (page > 0) params.set('page', String(page + 1));
    else params.delete('page');
    return this.joinUrl(path, params);
  };

  activeTab: Tab = 'pending';
  display = this.loadDisplay();
  readonly SaveState = SaveState;
  syncState = SaveState.Neutral;
  syncMessage: string | null = null;

  sourceItems: Listing[] = [];
  filteredItems: Listing[] = [];
  pagedItems: Listing[] = [];
  deckItems: Listing[] = [];
  readonly swipeHistory: Listing[] = [];

  page = 0;
  pageSize = this.loadPageSize();
  filtersExpanded = this.loadFiltersExpanded();
  sortField: ListingSortField;
  sortDirection: SortDirection;

  private readonly sortFields = LISTING_SORT_FIELDS;

  private pendingPageReset = false;
  private lastCriteria = '';
  private syncMessageTimeout?: ReturnType<typeof setTimeout>;

  constructor(
    readonly store: ListingsStore,
    private readonly listingsService: ListingsService,
    private readonly searchService: SearchService,
    readonly searchesService: SearchesService,
    private readonly sourcesService: SourcesService,
    private readonly destroyRef: DestroyRef,
    private readonly location: Location,
  ) {
    const storedSort = this.loadSort();
    this.sortField = storedSort.field;
    this.sortDirection = storedSort.direction;
  }

  ngOnInit(): void {
    this.searchesService.changes.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.pendingPageReset = true;
      this.refreshSource();
    });
    this.store.changes.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refreshSource());
    void this.store.loadAll();
  }

  ngAfterViewInit(): void {
    const popState = this.location.subscribe(() => this.applyUrl());
    this.destroyRef.onDestroy(() => popState.unsubscribe());
    Promise.resolve().then(() => this.applyUrl());
  }

  async sync(): Promise<void> {
    const searches = this.searchesService.active;
    if (searches.length === 0) {
      this.setSyncMessage('Active au moins une recherche (bouton Recherches) avant de synchroniser.');
      return;
    }

    this.syncState = SaveState.Loading;
    this.setSyncMessage(null);
    try {
      const summary = await this.listingsService.sync(searches);
      await this.store.loadAll();
      this.setSyncMessage(
        `${summary.nouvelles} nouvelle(s), ${summary.misesAJour} mise(s) à jour, ${summary.disparues} disparue(s)` +
          (summary.fusionnees ? `, ${summary.fusionnees} fusionnée(s)` : '') +
          ` - ${this.store.visibleAll().length} annonces suivies au total.` +
          (summary.failedSources?.length ? ` Échec sur : ${summary.failedSources.map((s) => this.sourcesService.label(s)).join(', ')}.` : '') +
          (summary.shortSources?.length
            ? ` Beaucoup moins de résultats que d’habitude sur ${summary.shortSources.map((s) => this.sourcesService.label(s)).join(', ')} : aucune annonce marquée disparue, vérifie ta recherche.`
            : ''),
      );
      this.syncState = SaveState.Ok;
    } catch {
      this.setSyncMessage('Erreur pendant la synchronisation, vérifie que le serveur tourne.');
      this.syncState = SaveState.Error;
    } finally {
      setTimeout(() => (this.syncState = SaveState.Neutral), 2000);
    }
  }

  get swiping(): boolean {
    return this.activeTab === 'pending' && this.display === 'swipe';
  }

  setDisplay(display: PendingDisplay): void {
    this.display = display;
    writeStorage(DISPLAY_STORAGE_KEY, display);
    this.refreshPage();
    this.syncUrl();
  }

  setTab(tab: Tab): void {
    this.location.go(this.tabUrl(tab));
    this.applyUrl();
  }

  async onSwipe({ listing, status }: { listing: Listing; status: SwipeDecision }): Promise<void> {
    this.swipeHistory.push(listing);
    await this.store.judge(listing, status);
  }

  async undoSwipe(): Promise<void> {
    const previous = this.swipeHistory.pop();
    if (previous) await this.store.judge(previous, previous.status, !!previous.reviewedAt);
  }

  onFiltered(items: Listing[]): void {
    this.filteredItems = items;
    this.refreshTabCounts();
    this.refreshPage();
    this.syncUrl();
  }

  toggleFilters(): void {
    this.filtersExpanded = !this.filtersExpanded;
    writeStorage(FILTERS_EXPANDED_STORAGE_KEY, this.filtersExpanded);
  }

  setSortField(field: ListingSortField): void {
    this.sortField = field;
    this.sortDirection = this.sortFields.find((f) => f.id === field)?.defaultDirection ?? 1;
    this.applySort();
  }

  toggleSortDirection(): void {
    this.sortDirection = this.sortDirection === 1 ? -1 : 1;
    this.applySort();
  }

  setPage(page: number): void {
    this.page = page;
    this.refreshPage();
    this.syncUrl();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  setPageSize(size: number): void {
    this.pageSize = size;
    this.page = 0;
    this.refreshPage();
    this.syncUrl();
    writeStorage(PAGE_SIZE_STORAGE_KEY, size);
  }

  private applyUrl(): void {
    const [path, query = ''] = this.location.path().split('?');
    const slug = path.replace(PATHS.listings, '').replace(/^\//, '');
    const tab = (Object.keys(VIEW_SLUGS) as Tab[]).find((t) => VIEW_SLUGS[t] === slug);
    if (!tab || !path.startsWith(`${PATHS.listings}/`)) {
      this.location.replaceState(`${PATHS.listings}/${VIEW_SLUGS[tab ?? 'pending']}`, query);
      this.applyUrl();
      return;
    }

    const params = new URLSearchParams(query);
    this.activeTab = tab;
    this.filterBar?.readParams(params, this.attributes);
    const sort = this.parseSort(params.get('sort')) ?? this.loadSort();
    this.sortField = sort.field;
    this.sortDirection = sort.direction;
    this.page = Math.max(0, (Number(params.get('page')) || 1) - 1);
    this.display = this.parseDisplay(params.get('display')) ?? this.loadDisplay();
    this.pendingPageReset = false;
    this.lastCriteria = this.criteria;

    this.refreshSource();
  }

  private syncUrl(): void {
    const params = this.filterBar?.toParams(this.attributes) ?? new URLSearchParams();
    if (this.sortField !== DEFAULT_SORT.field || this.sortDirection !== DEFAULT_SORT.direction) {
      params.set('sort', `${this.sortSlug(this.sortField)}-${this.sortDirection === 1 ? 'asc' : 'desc'}`);
    }
    if (this.page > 0) params.set('page', String(this.page + 1));
    if (this.activeTab === 'pending' && this.display !== 'grid') params.set('display', this.display);

    const path = `${PATHS.listings}/${VIEW_SLUGS[this.activeTab]}`;
    if (!this.location.isCurrentPathEqualTo(path, params.toString())) {
      this.location.replaceState(path, params.toString());
    }
  }

  private joinUrl(path: string, params: URLSearchParams): string {
    const query = params.toString();
    return query ? `${path}?${query}` : path;
  }

  private refreshSource(): void {
    fillFilterValues(this.attributes, this.store.visibleAll());
    this.sourceItems = this.listFor(this.activeTab);
    if (!this.filterBar) {
      this.filteredItems = this.sourceItems;
      this.refreshTabCounts();
      this.refreshPage();
      return;
    }
    this.filterBar.refresh(this.sourceItems, this.attributes);
  }

  private refreshTabCounts(): void {
    const search = this.filterBar?.searchComponent;
    const filters = this.filterBar?.filtersComponent;
    for (const tab of Object.keys(this.tabCounts) as Tab[]) {
      const list = this.listFor(tab);
      if (!search || !filters) {
        this.tabCounts[tab] = list.length;
        continue;
      }
      const searched = this.searchService.search(list, search.searchBy, this.attributes);
      this.tabCounts[tab] = filters.applyFiltersTo(searched, filters.filters, this.attributes).length;
    }
    this.tabCounts[this.activeTab] = this.filteredItems.length;
  }

  private refreshPage(): void {
    const criteria = this.criteria;
    if (this.pendingPageReset || criteria !== this.lastCriteria) {
      this.page = 0;
      this.pendingPageReset = false;
      this.lastCriteria = criteria;
    }

    if (!this.store.loading) {
      const lastPage = Math.max(0, Math.ceil(this.filteredItems.length / this.pageSize) - 1);
      this.page = Math.min(this.page, lastPage);
    }
    const sorted = sortListings(this.filteredItems, this.sortField, this.sortDirection);
    this.deckItems = this.swiping ? sorted.filter((l) => !l.removedAt) : [];
    this.pagedItems = sorted.slice(this.page * this.pageSize, (this.page + 1) * this.pageSize);
  }

  private setSyncMessage(message: string | null): void {
    clearTimeout(this.syncMessageTimeout);
    this.syncMessage = message;
    if (message) this.syncMessageTimeout = setTimeout(() => (this.syncMessage = null), 30_000);
  }

  private applySort(): void {
    this.pendingPageReset = true;
    this.refreshPage();
    this.syncUrl();
    writeStorage(SORT_STORAGE_KEY, { field: this.sortField, direction: this.sortDirection });
  }

  private listFor(tab: Tab): Listing[] {
    return this.store.visible(this.store.lists[tab]);
  }

  private parseSort(value: string | null): { field: ListingSortField; direction: SortDirection } | null {
    const match = value?.match(/^(.+)-(asc|desc)$/);
    const field = match && this.sortFields.find((f) => this.sortSlug(f.id) === match[1]);
    return field ? { field: field.id, direction: match[2] === 'asc' ? 1 : -1 } : null;
  }

  private sortSlug(field: ListingSortField): string {
    return field.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  }

  private loadSort(): { field: ListingSortField; direction: SortDirection } {
    const stored = readStorage<{ field: ListingSortField; direction: SortDirection }>(SORT_STORAGE_KEY);
    return stored && this.sortFields.some((f) => f.id === stored.field) && (stored.direction === 1 || stored.direction === -1) ? stored : DEFAULT_SORT;
  }

  private parseDisplay(value: string | null): PendingDisplay | null {
    return DISPLAYS.find((d) => d === value) ?? null;
  }

  private loadDisplay(): PendingDisplay {
    return this.parseDisplay(readStorage<string>(DISPLAY_STORAGE_KEY)) ?? 'grid';
  }

  private loadPageSize(): number {
    const stored = readStorage<number>(PAGE_SIZE_STORAGE_KEY);
    return stored !== null && this.pageSizeOptions.includes(stored) ? stored : this.pageSizeOptions[0];
  }

  private loadFiltersExpanded(): boolean {
    return readStorage<boolean>(FILTERS_EXPANDED_STORAGE_KEY) !== false;
  }

  get activeFilterCount(): number {
    return (this.filterBar?.filtersComponent?.filtersArray.length ?? 0) + (this.filterBar?.searchComponent?.searchBy.trim() ? 1 : 0);
  }

  get emptyMessage(): EmptyMessage | null {
    if (this.filteredItems.length > 0) return null;
    if (this.sourceItems.length > 0) return { icon: 'filter-circle-xmark', text: 'Aucune annonce ne correspond à cette recherche.' };
    return this.activeTab === 'pending' ? { icon: 'circle-check', text: 'Tout est trié.' } : { icon: 'inbox', text: "Rien ici pour l'instant." };
  }

  get currentMode(): CardMode {
    return this.activeTab;
  }

  private get criteria(): string {
    return JSON.stringify([this.filterBar?.searchComponent?.searchBy ?? '', this.filterBar?.filtersComponent?.filters ?? {}]);
  }
}
