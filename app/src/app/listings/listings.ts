import { MergesPage } from './merges-page/merges-page';
import { SwipeDecision, SwipeDeck } from './swipe-deck/swipe-deck';
import { Location } from '@angular/common';
import { AfterViewInit, Component, DestroyRef, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AgencyStatsView } from '../agency-stats/agency-stats';
import { computeAgencyStats } from '../agency-stats/agency-stats.util';
import { SearchModal } from '../immoweb-searches/search-modal/search-modal';
import { CostsModal } from '../costs-modal/costs-modal';
import { DestinationsModal } from '../destinations-modal/destinations-modal';
import { VISIT_STAGES, visitStageIndex } from '../shared/constants/visit-stages';
import { HEATING_LABELS } from '../shared/constants/listing-details';
import { LISTING_CATEGORIES, LISTING_STATUSES, ListingCategory, isListingCategory } from '../shared/constants/listing-statuses';
import { municipalityLabel } from '../shared/constants/municipalities';
import { SaveState } from '../shared/enums/save-state.enum';
import { Filters } from '../shared/filters/filters';
import { AgencyStats, Listing, ListingStatus, MergePair, MergesOverview, SOURCE_LABELS, VisitStage } from '../shared/models/listing.model';
import { Paginator } from '../shared/paginator/paginator';
import { Search } from '../shared/search/search';
import { SearchService } from '../shared/search/search.service';
import { SearchesService } from '../shared/services/searches.service';
import { ListingsService } from '../shared/services/listings.service';
import { TableCellType } from '../shared/table/table.enum';
import { TableAttribute, TableSort } from '../shared/table/table.type';
import { filtersToParams, paramsToFilters } from '../shared/utils/filter-params';
import { LISTING_SORT_FIELDS, ListingSortField, SortDirection, sortListings } from '../shared/utils/listing-sort';
import { readStorage, writeStorage } from '../shared/utils/storage';
import { isInZone } from '../shared/utils/zone';
import { Card, CardMode, ListingPatch } from './card/card';
import { DetailModal } from './detail-modal/detail-modal';
import { FilterBar } from './filter-bar/filter-bar';
import { Header, Tab } from './header/header';
import { MapView } from './map/map';
import { MergeModal } from './merge-modal/merge-modal';

const PAGE_SIZE_STORAGE_KEY = 'immo-tracker.page-size';
const SORT_STORAGE_KEY = 'immo-tracker.sort';
const FILTERS_EXPANDED_STORAGE_KEY = 'immo-tracker.filters-expanded';
const DEFAULT_SORT: { field: ListingSortField; direction: SortDirection } = { field: 'recent', direction: -1 };

const VIEW_SLUGS = {
  ...Object.fromEntries(LISTING_CATEGORIES.map((category) => [category, LISTING_STATUSES[category].slug])),
  swipe: 'discover',
  visits: 'visits',
  merges: 'duplicates',
  agencies: 'agencies',
  map: 'map',
} as Record<Tab, string>;

export type AgencyStatsRow = AgencyStats & { municipalityLabels: string[] };

@Component({
  selector: 'app-listings',
  standalone: true,
  imports: [Card, AgencyStatsView, SearchModal, Header, FilterBar, MapView, DetailModal, MergeModal, Paginator, DestinationsModal, CostsModal, SwipeDeck, MergesPage],
  templateUrl: './listings.html',
})
export class Listings implements OnInit, AfterViewInit {
  @ViewChild(FilterBar) filterBar?: FilterBar;

  readonly pageSizeOptions = [48, 102, 150];
  readonly tabCounts: Record<Tab, number> = { pending: 0, oui: 0, peutetre: 0, non: 0, removed: 0, swipe: 0, visits: 0, merges: 0, agencies: 0, map: 0 };

  readonly listingAttributes: TableAttribute[] = [
    { name: 'title', label: 'Titre', type: TableCellType.Text, param: 'title' },
    { name: 'locality', label: 'Commune', type: TableCellType.Text, isFilter: false },
    { name: 'postalCode', label: 'Commune', type: TableCellType.Text, values: [], multi: true, param: 'municipality' },
    { name: 'agencyNames', label: 'Agence', type: TableCellType.Text, values: [], multi: true, param: 'agency', filterComparison: (agency: string, wanted: string) => agency === wanted },
    { name: 'subtype', label: 'Sous-type', type: TableCellType.Text, values: [], param: 'subtype' },
    { name: 'flagMain', label: 'État', type: TableCellType.Text, values: [], param: 'state' },
    { name: 'peb', label: 'PEB', type: TableCellType.Text, values: [], multi: true, param: 'peb', filterComparison: (peb: string | null, wanted: string) => peb === wanted },
    {
      name: 'flagMain', filterKey: 'underOption', label: 'Sous option', type: TableCellType.Boolean, param: 'under-option',
      filterComparison: (flag: string | null, underOption: boolean) => (flag === 'under_option') === underOption,
    },
    { name: 'isAuction', label: 'Vente publique', type: TableCellType.Boolean, param: 'auction', filterComparison: (isAuction: boolean | undefined, wanted: boolean) => !!isAuction === wanted },
    { name: 'price', label: 'Prix', type: TableCellType.Currency, param: 'price' },
    { name: 'bedroomCount', label: 'Chambres', type: TableCellType.Number, param: 'bedrooms' },
    { name: 'netHabitableSurface', label: 'Surface habitable', type: TableCellType.Number, param: 'surface' },
    { name: 'landSurface', label: 'Terrain', type: TableCellType.Number, param: 'land' },
    { name: 'totalMonthlyCost', label: 'Total / mois (charges comprises)', type: TableCellType.Currency, param: 'total' },
    { name: 'trueCost.total', label: 'Coût réel estimé / mois', type: TableCellType.Currency, param: 'true-cost' },
    { name: 'monthlyCharges', label: 'Charges', type: TableCellType.Currency, param: 'charges' },
    { name: 'floor', label: 'Étage', type: TableCellType.Number, param: 'floor' },
    // Walking minutes to the nearest STIB stop: listings without coordinates never match.
    { name: 'transit.nearestWalkMinutes', label: 'Arrêt le plus proche (min à pied)', type: TableCellType.Number, param: 'stop-min' },
    { name: 'transit.metro.walkMinutes', label: 'Métro (min à pied)', type: TableCellType.Number, param: 'metro-min' },
    { name: 'transit.tram.walkMinutes', label: 'Tram (min à pied)', type: TableCellType.Number, param: 'tram-min' },
    // Longest commute over all destinations ("Trajets"): unknown or no destination never matches.
    { name: 'commuteTransitMinutes', label: 'Trajet en transports (min)', type: TableCellType.Number, param: 'commute-transit' },
    { name: 'commuteBikeMinutes', label: 'Trajet à vélo (min)', type: TableCellType.Number, param: 'commute-bike' },
    { name: 'energyConsumption', label: 'Énergie (kWh/m²/an)', type: TableCellType.Number, param: 'energy' },
    {
      name: 'heatingType', label: 'Chauffage', type: TableCellType.Text, multi: true, param: 'heating',
      values: Object.entries(HEATING_LABELS).map(([id, value]) => ({ id, value })),
      filterComparison: (heating: string | null, wanted: string) => heating === wanted,
    },
    // The ad says yes or no for these; unknown listings never match either answer.
    { name: 'waterIncluded', label: 'Eau comprise', type: TableCellType.Boolean, param: 'water-included', filterComparison: (v: boolean | null, wanted: boolean) => v === wanted },
    { name: 'heatingIncluded', label: 'Chauffage compris', type: TableCellType.Boolean, param: 'heating-included', filterComparison: (v: boolean | null, wanted: boolean) => v === wanted },
    { name: 'electricityIncluded', label: 'Électricité comprise', type: TableCellType.Boolean, param: 'electricity-included', filterComparison: (v: boolean | null, wanted: boolean) => v === wanted },
    { name: 'internetIncluded', label: 'Internet compris', type: TableCellType.Boolean, param: 'internet-included', filterComparison: (v: boolean | null, wanted: boolean) => v === wanted },
    { name: 'isFurnished', label: 'Meublé', type: TableCellType.Boolean, param: 'furnished', filterComparison: (v: boolean | null, wanted: boolean) => v === wanted },
    { name: 'petsAllowed', label: 'Animaux acceptés', type: TableCellType.Boolean, param: 'pets', filterComparison: (v: boolean | null, wanted: boolean) => v === wanted },
    // Sites mostly only say "yes" for these: no answer means no.
    { name: 'hasLift', label: 'Ascenseur', type: TableCellType.Boolean, param: 'lift', filterComparison: (v: boolean | null, wanted: boolean) => !!v === wanted },
    { name: 'hasTerrace', label: 'Terrasse', type: TableCellType.Boolean, param: 'terrace', filterComparison: (v: boolean | null, wanted: boolean) => !!v === wanted },
    { name: 'hasGarden', label: 'Jardin', type: TableCellType.Boolean, param: 'garden', filterComparison: (v: boolean | null, wanted: boolean) => !!v === wanted },
    { name: 'hasCellar', label: 'Cave', type: TableCellType.Boolean, param: 'cellar', filterComparison: (v: boolean | null, wanted: boolean) => !!v === wanted },
    { name: 'availableImmediately', label: 'Libre de suite', type: TableCellType.Boolean, param: 'available-now', filterComparison: (v: boolean | null, wanted: boolean) => !!v === wanted },
    { name: 'toVisit', label: 'Visite en cours', type: TableCellType.Boolean, param: 'to-visit' },
    { name: 'latitude', filterKey: 'zone', label: 'Zone', type: TableCellType.Zone, param: 'zone', filterComparison: (_: unknown, zone: string, listing: Listing) => isInZone(listing.latitude, listing.longitude, zone) },
    {
      name: 'status', label: 'Réponse', type: TableCellType.Text, multi: true, isFilter: false, param: 'status', paramValues: VIEW_SLUGS,
      values: LISTING_CATEGORIES.map((id) => ({ id, value: LISTING_STATUSES[id].label })),
      filterComparison: (status: ListingStatus, wanted: string, listing: Listing) => (wanted === 'removed' ? !!listing.removedAt : !listing.removedAt && status === wanted),
    },
  ];

  readonly agencyAttributes: TableAttribute[] = [
    { name: 'agencyName', label: 'Agence', type: TableCellType.Text, param: 'agency' },
    { name: 'municipalityLabels', label: 'Communes', type: TableCellType.Text, param: 'municipality' },
    { name: 'oui', label: LISTING_STATUSES.oui.label, type: TableCellType.Number, param: LISTING_STATUSES.oui.slug },
    { name: 'peutetre', label: LISTING_STATUSES.peutetre.label, type: TableCellType.Number, param: LISTING_STATUSES.peutetre.slug },
    { name: 'non', label: LISTING_STATUSES.non.label, type: TableCellType.Number, param: LISTING_STATUSES.non.slug },
    { name: 'avgPrice', label: 'Prix moyen', type: TableCellType.Currency, param: 'avg-price' },
    { name: 'total', label: 'Total', type: TableCellType.Number, param: 'total' },
  ];

  readonly tabUrl = (tab: Tab): string => {
    const current = new URLSearchParams(this.location.path().split('?')[1] ?? '');
    const crossesAgencies = (this.activeTab === 'agencies') !== (tab === 'agencies');
    const params = crossesAgencies ? new URLSearchParams() : current;
    params.delete('page');
    if (tab !== 'map') params.delete('status');
    return this.joinUrl(`/${VIEW_SLUGS[tab]}`, params);
  };

  readonly pageUrl = (page: number): string => {
    const [path, query = ''] = this.location.path().split('?');
    const params = new URLSearchParams(query);
    if (page > 0) params.set('page', String(page + 1));
    else params.delete('page');
    return this.joinUrl(path, params);
  };

  activeTab: Tab = 'pending';
  readonly SaveState = SaveState;
  syncState = SaveState.Neutral;
  loading = false;
  syncMessage: string | null = null;

  lists: Record<ListingCategory, Listing[]> = { pending: [], oui: [], peutetre: [], non: [], removed: [] };
  agencyStats: AgencyStatsRow[] = [];

  sourceItems: any[] = [];
  filteredItems: any[] = [];
  pagedItems: Listing[] = [];
  /** Découvrir: every listing left to judge, in the chosen order. */
  deckItems: Listing[] = [];
  readonly swipeHistory: Listing[] = [];
  /** The Visites tab's cards, one section per stage. */
  visitSections: { label: string; items: Listing[] }[] = [];
  mapItems: Listing[] = [];

  page = 0;
  pageSize = this.loadPageSize();
  filtersExpanded = this.loadFiltersExpanded();
  sortField: ListingSortField;
  sortDirection: SortDirection;

  mergeSource: Listing | null = null;
  mergeCandidates: Listing[] = [];
  /** The listing the map opens on, from a card's "Voir sur la carte" (`focus` in the URL). */
  focusId: string | null = null;
  agencySort: TableSort | null = null;
  merges: MergesOverview | null = null;
  drawingZone = false;

  historyDetail: Listing | null = null;
  historyDetailCanUnlink = true;

  private readonly sortFields = LISTING_SORT_FIELDS;

  private pendingPageReset = false;
  private lastCriteria = '';
  private syncMessageTimeout?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly listingsService: ListingsService,
    private readonly searchService: SearchService,
    readonly searchesService: SearchesService,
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
    this.loadAll();
  }

  ngAfterViewInit(): void {
    const popState = this.location.subscribe(() => this.applyUrl());
    this.destroyRef.onDestroy(() => popState.unsubscribe());
    Promise.resolve().then(() => this.applyUrl());
  }

  async loadAll(): Promise<void> {
    this.loading = true;
    try {
      const loaded = await Promise.all(
        LISTING_CATEGORIES.map((category) => (category === 'removed' ? this.listingsService.findRemoved() : this.listingsService.findByStatus(category))),
      );
      this.lists = Object.fromEntries(LISTING_CATEGORIES.map((category, index) => [category, loaded[index]])) as Record<ListingCategory, Listing[]>;
      this.countSuggestions();
    } finally {
      this.loading = false;
      this.refreshSource();
    }
    void this.loadMerges();
  }

  /** The Doublons page and the suggestion counts on cards; slower than the lists, so after them. */
  private async loadMerges(): Promise<void> {
    try {
      this.merges = await this.listingsService.merges();
    } catch {
      this.merges = { sure: [], likely: [], suspicious: [] };
    }
    this.countSuggestions();
    this.refreshTabCounts();
  }

  /** The pairs (sure or likely) that involve this listing's group, best first. */
  pairsFor(listing: Listing): MergePair[] {
    const pairs = this.merges ? [...this.merges.sure, ...this.merges.likely] : [];
    return pairs.filter((p) => p.a.groupId === listing.groupId || p.b.groupId === listing.groupId).sort((x, y) => y.score - x.score);
  }

  async sync(): Promise<void> {
    const searches = this.searchesService.active;
    if (searches.length === 0) {
      this.setSyncMessage('Active au moins une recherche (bouton Recherches) avant de synchroniser.');
      return;
    }

    this.syncState = SaveState.Loading;
    this.setSyncMessage('Synchronisation en cours, souvent 1 à 2 minutes. Tu peux continuer à trier pendant ce temps.', null);
    try {
      const summary = await this.listingsService.sync(searches);
      this.setSyncMessage(
        `${summary.nouvelles} nouvelle(s), ${summary.misesAJour} mise(s) à jour, ${summary.disparues} disparue(s)` +
          (summary.fusionnees ? `, ${summary.fusionnees} déjà suivie(s) sur un autre site` : '') +
          ` - ${summary.total} annonces suivies au total.` +
          (summary.failedSources?.length ? ` Échec sur : ${summary.failedSources.map((s) => SOURCE_LABELS[s]).join(', ')}.` : '') +
          (summary.shortSources?.length
            ? ` Beaucoup moins de résultats que d’habitude sur ${summary.shortSources.map((s) => SOURCE_LABELS[s]).join(', ')} : aucune annonce marquée disparue, vérifie ta recherche.`
            : ''),
      );
      await this.loadAll();
      this.syncState = SaveState.Ok;
    } catch (error) {
      this.setSyncMessage("Erreur pendant la synchronisation, vérifie que le serveur tourne.");
      this.syncState = SaveState.Error;
    } finally {
      setTimeout(() => (this.syncState = SaveState.Neutral), 2000);
    }
  }

  setTab(tab: Tab): void {
    this.location.go(this.tabUrl(tab));
    this.applyUrl();
  }

  showOnMap(listing: Listing): void {
    const [path, query = ''] = this.tabUrl('map').split('?');
    const params = new URLSearchParams(query);
    params.set('focus', listing.id);
    this.location.go(this.joinUrl(path, params));
    this.applyUrl();
  }

  sortAgencies(sort: TableSort): void {
    const [path, query = ''] = this.location.path().split('?');
    const params = new URLSearchParams(query);
    params.set('sort', this.agencySortParam(sort));
    params.delete('page');
    this.location.go(this.joinUrl(path, params));
    this.applyUrl();
  }

  /** Opens the first tab that has a listing from this agency, filtered on it. */
  openAgency(agencyName: string): void {
    const tab = LISTING_CATEGORIES.find((category) => this.visibleListFor(category).some((l) => l.agencyNames?.includes(agencyName))) ?? 'oui';
    const [path, query = ''] = this.tabUrl(tab).split('?');
    const params = new URLSearchParams(query);
    params.set('agency', agencyName);
    this.location.go(this.joinUrl(path, params));
    this.applyUrl();
  }

  async onStatusChange({ listing, status }: { listing: Listing; status: ListingStatus }): Promise<void> {
    await this.judge(listing, status, true);
  }

  /** A swipe: remembered so Retour arrière can put the card back exactly as it was. */
  async onSwipe({ listing, status }: { listing: Listing; status: SwipeDecision }): Promise<void> {
    this.swipeHistory.push(listing);
    await this.judge(listing, status, true);
  }

  async undoSwipe(): Promise<void> {
    const previous = this.swipeHistory.pop();
    if (previous) await this.judge(previous, previous.status, !!previous.reviewedAt);
  }

  /** Moves the listing to `status`; `reviewed` says whether it counts as judged by you (out of Découvrir). */
  private async judge(listing: Listing, status: ListingStatus, reviewed: boolean): Promise<void> {
    const current = Object.values(this.lists).flat().find((l) => l.id === listing.id) ?? listing;
    const reviewedAt = reviewed ? (current.reviewedAt && !listing.reviewedAt ? current.reviewedAt : new Date().toISOString()) : null;
    this.lists[current.status] = this.lists[current.status].filter((l) => l.id !== listing.id);
    this.lists[status] = [{ ...current, status, reviewedAt }, ...this.lists[status]];
    this.refreshSource();

    try {
      await this.listingsService.update(listing.id, { status, reviewed });
    } catch (error) {
      await this.loadAll();
    }
  }

  async onListingChange({ listing, patch }: { listing: Listing; patch: ListingPatch }): Promise<void> {
    try {
      const updated = await this.listingsService.update(listing.id, patch);
      for (const list of Object.values(this.lists)) {
        const idx = list.findIndex((l) => l.id === listing.id);
        if (idx !== -1) list[idx] = { ...list[idx], ...updated };
      }
      this.refreshSource();
    } catch (error) {
      await this.loadAll();
    }
  }

  onFiltered(items: any[]): void {
    this.filteredItems = items;
    this.refreshTabCounts();
    this.refreshPage();
    this.syncUrl();
  }

  setZone(zone: string | null): void {
    const filters = this.filtersComponent;
    if (!filters) return;
    const { zone: _, ...rest } = filters.filters;
    filters.filters = zone ? { ...rest, zone: { value: zone, label: 'Zone' } } : rest;
    this.refreshSource();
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

  openMergePicker(listing: Listing): void {
    this.mergeSource = listing;
    this.mergeCandidates = Object.values(this.lists).flat();
  }

  closeMergePicker(): void {
    this.mergeSource = null;
  }

  async onMerged(): Promise<void> {
    this.mergeSource = null;
    await this.loadAll();
  }

  openHistoryDetail(listing: Listing): void {
    this.historyDetail = listing;
    this.historyDetailCanUnlink = true;
  }

  openMergePreview(listing: Listing): void {
    this.historyDetail = listing;
    this.historyDetailCanUnlink = false;
  }

  closeHistoryDetail(): void {
    this.historyDetail = null;
  }

  async onUnlinked(): Promise<void> {
    this.historyDetail = null;
    await this.loadAll();
  }

  private applyUrl(): void {
    const [path, query = ''] = this.location.path().split('?');
    const tab = (Object.keys(VIEW_SLUGS) as Tab[]).find((t) => VIEW_SLUGS[t] === path.replace(/^\//, ''));
    if (!tab) {
      this.location.replaceState(`/${VIEW_SLUGS.pending}`, query);
      this.applyUrl();
      return;
    }

    const params = new URLSearchParams(query);
    this.activeTab = tab;
    this.drawingZone = false;
    this.focusId = params.get('focus');
    this.listingAttributes.find((a) => a.name === 'status')!.isFilter = tab === 'map';
    if (this.searchComponent) this.searchComponent.searchBy = params.get('q') ?? '';
    if (this.filtersComponent) this.filtersComponent.filters = paramsToFilters(params, this.currentAttributes);
    const sort = this.parseSort(params.get('sort')) ?? this.loadSort();
    this.sortField = sort.field;
    this.sortDirection = sort.direction;
    this.agencySort = tab === 'agencies' ? this.parseAgencySort(params.get('sort')) : null;
    this.page = Math.max(0, (Number(params.get('page')) || 1) - 1);
    this.pendingPageReset = false;
    this.lastCriteria = this.criteria;

    this.refreshSource();
  }

  private syncUrl(): void {
    const params = new URLSearchParams();
    const search = this.searchComponent?.searchBy.trim();
    if (search) params.set('q', search);
    if (this.filtersComponent) filtersToParams(this.filtersComponent.filters, this.currentAttributes, params);
    if (this.activeTab === 'agencies') {
      if (this.agencySort) params.set('sort', this.agencySortParam(this.agencySort));
    } else if (this.sortField !== DEFAULT_SORT.field || this.sortDirection !== DEFAULT_SORT.direction) {
      params.set('sort', `${this.sortSlug(this.sortField)}-${this.sortDirection === 1 ? 'asc' : 'desc'}`);
    }
    if (this.page > 0) params.set('page', String(this.page + 1));

    const path = `/${VIEW_SLUGS[this.activeTab]}`;
    if (!this.location.isCurrentPathEqualTo(path, params.toString())) {
      this.location.replaceState(path, params.toString());
    }
  }

  private joinUrl(path: string, params: URLSearchParams): string {
    const query = params.toString();
    return query ? `${path}?${query}` : path;
  }

  private refreshSource(): void {
    this.refreshFilterValues();
    if (this.activeTab === 'agencies') {
      this.agencyStats = computeAgencyStats(this.allVisibleListings()).map((s) => ({
        ...s,
        municipalityLabels: s.municipalities.map((m) => `${m.locality} (${m.count})`),
      }));
    }
    this.sourceItems = this.activeTab === 'agencies' ? this.agencyStats : this.visibleListFor(this.activeTab);

    const search = this.searchComponent;
    const filters = this.filtersComponent;
    if (!search || !filters) {
      this.filteredItems = this.sourceItems;
      this.refreshTabCounts();
      this.refreshPage();
      return;
    }

    search.array = this.sourceItems;
    search.attributes = this.currentAttributes;
    filters.items = this.sourceItems;
    filters.attributes = this.currentAttributes;

    search.search(0);
  }

  private refreshFilterValues(): void {
    const all = this.allVisibleListings();

    for (const name of ['agencyNames', 'subtype', 'flagMain', 'peb'] as const) {
      const attribute = this.listingAttributes.find((a) => a.name === name);
      if (!attribute) continue;
      attribute.values = [...new Set(all.flatMap((l) => l[name] ?? []).filter((v): v is string => !!v))].sort();
    }

    const postalCodeAttribute = this.listingAttributes.find((a) => a.name === 'postalCode');
    if (postalCodeAttribute) {
      const localityByPostalCode = new Map<string, string | null>();
      for (const l of all) {
        if (l.postalCode && !localityByPostalCode.has(l.postalCode)) localityByPostalCode.set(l.postalCode, l.locality);
      }
      postalCodeAttribute.values = [...localityByPostalCode.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([postalCode, locality]) => ({ id: postalCode, value: municipalityLabel(postalCode, locality) }));
    }
  }

  private refreshTabCounts(): void {
    const search = this.searchComponent;
    const filters = this.filtersComponent;
    for (const tab of [...LISTING_CATEGORIES, 'swipe', 'visits'] as const) {
      const list = this.visibleListFor(tab);
      if (!search || !filters || this.activeTab === 'agencies') {
        this.tabCounts[tab] = list.length;
        continue;
      }
      const searched = this.searchService.search(list, search.searchBy, this.listingAttributes);
      this.tabCounts[tab] = filters.applyFiltersTo(searched, filters.filters, this.listingAttributes).length;
    }
    this.tabCounts.merges = this.merges ? this.merges.likely.length + this.merges.suspicious.length + (this.merges.sure.length ? 1 : 0) : 0;
    if (isListingCategory(this.activeTab) || this.activeTab === 'visits' || this.activeTab === 'swipe') {
      this.tabCounts[this.activeTab] = this.filteredItems.length;
    }
  }

  private refreshPage(): void {
    const criteria = this.criteria;
    if (this.pendingPageReset || criteria !== this.lastCriteria) {
      this.page = 0;
      this.pendingPageReset = false;
      this.lastCriteria = criteria;
    }

    if (!this.loading) {
      const lastPage = Math.max(0, Math.ceil(this.filteredItems.length / this.pageSize) - 1);
      this.page = Math.min(this.page, lastPage);
    }
    const sorted =
      this.activeTab === 'agencies' ? this.filteredItems : this.activeTab === 'visits' ? sortVisits(this.filteredItems) : sortListings(this.filteredItems, this.sortField, this.sortDirection);
    this.deckItems = this.activeTab === 'swipe' ? sorted : [];
    this.pagedItems = sorted.slice(this.page * this.pageSize, (this.page + 1) * this.pageSize);
    this.visitSections = VISIT_STAGES.map((s) => ({ label: s.label, items: this.pagedItems.filter((l) => l.visit?.stage === s.id) })).filter((s) => s.items.length);
    // Gone and Non listings stay off the map unless the status filter asks for them, or a card sent you to one.
    const wantedStatuses = [this.filtersComponent?.filters['status']?.value ?? []].flat();
    this.mapItems = this.filteredItems.filter(
      (l) => l.id === this.focusId || (l.removedAt ? wantedStatuses.includes('removed') : l.status !== 'non' || wantedStatuses.includes('non')),
    );
  }

  private countSuggestions(): void {
    const all = Object.values(this.lists).flat();
    for (const listing of all) {
      listing.agencyNames = [...new Set([listing, ...(listing.groupHistory ?? [])].map((l) => l.agencyName).filter((name): name is string => !!name))];
      const pairs = this.pairsFor(listing);
      listing.suggestionCount = pairs.length;
      listing.bestSuggestionScore = pairs[0]?.score;
    }
  }

  /** Shows a message under the filters for `duration` ms, or until the next one when null. */
  private setSyncMessage(message: string | null, duration: number | null = 30_000): void {
    clearTimeout(this.syncMessageTimeout);
    this.syncMessage = message;
    if (message && duration !== null) {
      this.syncMessageTimeout = setTimeout(() => (this.syncMessage = null), duration);
    }
  }

  private applySort(): void {
    this.pendingPageReset = true;
    this.refreshPage();
    this.syncUrl();
    writeStorage(SORT_STORAGE_KEY, { field: this.sortField, direction: this.sortDirection });
  }

  private allVisibleListings(): Listing[] {
    return LISTING_CATEGORIES.flatMap((tab) => this.visibleListFor(tab));
  }

  private visibleListFor(tab: Tab): Listing[] {
    const activeSearchIds = new Set(this.searchesService.active.map((s) => s.id));
    const all = () => Object.values(this.lists).flat();
    const list = isListingCategory(tab) ? this.lists[tab] : tab === 'map' ? all() : tab === 'visits' ? all().filter((l) => l.visit) : tab === 'swipe' ? [...this.lists.pending, ...this.lists.peutetre].filter((l) => !l.reviewedAt && !l.removedAt) : [];
    return list.filter((l) => !l.searchIds?.length || l.searchIds.some((id) => activeSearchIds.has(id)));
  }

  private parseSort(value: string | null): { field: ListingSortField; direction: SortDirection } | null {
    const match = value?.match(/^(.+)-(asc|desc)$/);
    const field = match && this.sortFields.find((f) => this.sortSlug(f.id) === match[1]);
    return field ? { field: field.id, direction: match[2] === 'asc' ? 1 : -1 } : null;
  }

  private agencySortParam(sort: TableSort): string {
    const param = this.agencyAttributes.find((a) => a.name === sort.name)?.param ?? sort.name;
    return `${param}-${sort.sorted === 1 ? 'asc' : 'desc'}`;
  }

  private parseAgencySort(value: string | null): TableSort | null {
    const match = value?.match(/^(.+)-(asc|desc)$/);
    const attribute = match && this.agencyAttributes.find((a) => a.param === match[1]);
    return attribute ? { name: attribute.name, sorted: match[2] === 'asc' ? 1 : 2 } : null;
  }

  private sortSlug(field: ListingSortField): string {
    return field.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  }

  private loadSort(): { field: ListingSortField; direction: SortDirection } {
    const stored = readStorage<{ field: ListingSortField; direction: SortDirection }>(SORT_STORAGE_KEY);
    return stored && this.sortFields.some((f) => f.id === stored.field) && (stored.direction === 1 || stored.direction === -1) ? stored : DEFAULT_SORT;
  }

  private loadPageSize(): number {
    const stored = readStorage<number>(PAGE_SIZE_STORAGE_KEY);
    return stored !== null && this.pageSizeOptions.includes(stored) ? stored : this.pageSizeOptions[0];
  }

  private loadFiltersExpanded(): boolean {
    return readStorage<boolean>(FILTERS_EXPANDED_STORAGE_KEY) !== false;
  }

  get activeFilterCount(): number {
    return (this.filtersComponent?.filtersArray.length ?? 0) + (this.searchComponent?.searchBy.trim() ? 1 : 0);
  }

  get emptyMessage(): string | null {
    if (this.loading) return 'Chargement…';
    if (this.filteredItems.length > 0) return null;
    if (this.sourceItems.length > 0) return this.activeTab === 'agencies' ? 'Aucune agence ne correspond à cette recherche.' : 'Aucune annonce ne correspond à cette recherche.';
    if (this.activeTab === 'swipe' || this.activeTab === 'merges') return null;
    if (this.activeTab === 'visits') return 'Aucune visite suivie. Clique sur ☆ sur une annonce Oui ou Peut-être pour la suivre ici.';
    return this.activeTab === 'pending' ? 'Tout est trié.' : "Rien ici pour l'instant.";
  }

  get zone(): string | null {
    return this.filtersComponent?.filters['zone']?.value ?? null;
  }

  get isFullHeight(): boolean {
    return this.activeTab === 'map' || this.activeTab === 'agencies';
  }

  get isListView(): boolean {
    return isListingCategory(this.activeTab) || this.activeTab === 'visits';
  }

  /** The Visites tab has its own order (stage, then date): no sort menu there. */
  get showSort(): boolean {
    return isListingCategory(this.activeTab) || this.activeTab === 'swipe';
  }

  get currentMode(): CardMode {
    return isListingCategory(this.activeTab) ? this.activeTab : this.activeTab === 'visits' ? 'visits' : 'pending';
  }

  get currentAttributes(): TableAttribute[] {
    return this.activeTab === 'agencies' ? this.agencyAttributes : this.listingAttributes;
  }

  private get criteria(): string {
    return JSON.stringify([this.searchComponent?.searchBy ?? '', this.filtersComponent?.filters ?? {}]);
  }

  private get searchComponent(): Search | undefined {
    return this.filterBar?.searchComponent;
  }

  private get filtersComponent(): Filters | undefined {
    return this.filterBar?.filtersComponent;
  }
}

/** Visits by stage, then the soonest visit first; undated ones last in their stage. */
function sortVisits(listings: Listing[]): Listing[] {
  const stage = (l: Listing) => visitStageIndex(l.visit?.stage as VisitStage | undefined);
  return [...listings].sort((a, b) => stage(a) - stage(b) || (a.visit?.at ?? '\uffff').localeCompare(b.visit?.at ?? '\uffff'));
}
