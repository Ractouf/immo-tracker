import { Location } from '@angular/common';
import { AfterViewInit, Component, DestroyRef, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LISTING_CATEGORIES, LISTING_STATUSES } from '../shared/constants/listing-statuses';
import { PATHS } from '../shared/constants/paths';
import { EmptyMessage, EmptyState } from '../shared/empty-state/empty-state';
import { FilterBar } from '../shared/filter-bar/filter-bar';
import { AgencyStats } from '../shared/models/listing.model';
import { PageHeader } from '../shared/page-header/page-header';
import { ListingsStore } from '../shared/services/listings-store.service';
import { TableCellType } from '../shared/table/table.enum';
import { TableAttribute, TableSort } from '../shared/table/table.type';
import { AgencyStatsView } from './agency-stats';
import { computeAgencyStats } from './agency-stats.util';

type AgencyStatsRow = AgencyStats & { municipalityLabels: string[] };

@Component({
  selector: 'app-agencies-page',
  imports: [AgencyStatsView, EmptyState, FilterBar, PageHeader],
  templateUrl: './agencies-page.html',
  host: { class: 'flex h-full flex-col' },
})
export class AgenciesPage implements OnInit, AfterViewInit {
  @ViewChild(FilterBar) filterBar!: FilterBar;

  readonly attributes: TableAttribute[] = [
    { name: 'agencyName', label: 'Agence', type: TableCellType.Text, param: 'agency' },
    { name: 'municipalityLabels', label: 'Communes', type: TableCellType.Text, param: 'municipality' },
    { name: 'oui', label: LISTING_STATUSES.oui.label, type: TableCellType.Number, param: LISTING_STATUSES.oui.slug },
    { name: 'peutetre', label: LISTING_STATUSES.peutetre.label, type: TableCellType.Number, param: LISTING_STATUSES.peutetre.slug },
    { name: 'non', label: LISTING_STATUSES.non.label, type: TableCellType.Number, param: LISTING_STATUSES.non.slug },
    { name: 'avgPrice', label: 'Prix moyen', type: TableCellType.Currency, param: 'avg-price' },
    { name: 'total', label: 'Total', type: TableCellType.Number, param: 'total' },
  ];

  rows: AgencyStatsRow[] = [];
  filteredRows: AgencyStatsRow[] = [];
  sort: TableSort | null = null;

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

  onFiltered(rows: AgencyStatsRow[]): void {
    this.filteredRows = rows;
    this.syncUrl();
  }

  sortBy(sort: TableSort): void {
    this.sort = sort;
    this.location.go(PATHS.agencies, this.urlParams().toString());
  }

  openAgency(agencyName: string): void {
    const category = LISTING_CATEGORIES.find((c) => this.store.visible(this.store.lists[c]).some((l) => l.agencyNames?.includes(agencyName))) ?? 'oui';
    window.location.assign(`${PATHS.listings}/${LISTING_STATUSES[category].slug}?${new URLSearchParams({ agency: agencyName })}`);
  }

  get emptyMessage(): EmptyMessage | null {
    if (this.filteredRows.length) return null;
    return this.rows.length ? { icon: 'filter-circle-xmark', text: 'Aucune agence ne correspond à cette recherche.' } : { icon: 'building', text: "Rien ici pour l'instant." };
  }

  private applyUrl(): void {
    const params = new URLSearchParams(this.location.path().split('?')[1] ?? '');
    this.filterBar.readParams(params, this.attributes);
    this.sort = this.parseSort(params.get('sort'));
    this.refresh();
  }

  private refresh(): void {
    this.rows = computeAgencyStats(this.store.visibleAll()).map((s) => ({ ...s, municipalityLabels: s.municipalities.map((m) => `${m.locality} (${m.count})`) }));
    this.filterBar?.refresh(this.rows, this.attributes);
  }

  private syncUrl(): void {
    const query = this.urlParams().toString();
    if (!this.location.isCurrentPathEqualTo(PATHS.agencies, query)) this.location.replaceState(PATHS.agencies, query);
  }

  private urlParams(): URLSearchParams {
    const params = this.filterBar.toParams(this.attributes);
    if (this.sort) {
      const param = this.attributes.find((a) => a.name === this.sort!.name)?.param ?? this.sort.name;
      params.set('sort', `${param}-${this.sort.sorted === 1 ? 'asc' : 'desc'}`);
    }
    return params;
  }

  private parseSort(value: string | null): TableSort | null {
    const match = value?.match(/^(.+)-(asc|desc)$/);
    const attribute = match && this.attributes.find((a) => a.param === match[1]);
    return attribute ? { name: attribute.name, sorted: match[2] === 'asc' ? 1 : 2 } : null;
  }
}
