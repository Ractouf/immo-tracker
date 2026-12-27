import { DatePipe, NgClass } from '@angular/common';
import { Component, DestroyRef, EventEmitter, Inject, Input, LOCALE_ID, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Badge } from '../badge/badge';
import { ConfirmService } from '../confirm/confirm.service';
import { formatVisitDate, lastAppointment, nextAppointment, visitLabel, visitProgress } from '../constants/visit-stages';
import { ListingSpecs } from '../listing-specs/listing-specs';
import { UNKNOWN_AGENCY } from '../constants/agencies';
import { LISTING_STATUSES, ListingCategory } from '../constants/listing-statuses';
import { CommuteMode, Listing, ListingAddress, ListingCommute, ListingStatus, PriceHistoryEntry, PublicSale, PublicSaleInput, VisitPatch } from '../models/listing.model';
import { PebBadge } from '../peb-badge/peb-badge';
import { DATE_FORMATS } from '../constants/date-formats';
import { CommunePipe } from '../pipes/commune.pipe';
import { MinutesPipe, NO_TRANSIT_ROUTE } from '../pipes/minutes.pipe';
import { PricePipe } from '../pipes/price.pipe';
import { Price } from './price/price';
import { SearchesService } from '../services/searches.service';
import { SourcesService } from '../services/sources.service';
import { AddressMatch, DestinationsService } from '../../options/destinations/destinations.service';
import { Dropdown } from '../dropdown/dropdown';
import { PriceSpread, STOP_CHIP_CLASS, chargesCover, costTooltip, listingTags, priceSpread, NEARBY_PANELS, NearbyPanel, NearbyPlace, availablePanels, nearbyShops, resolvePanel, stopChipContent, stopRoute, transitStops, tripRoute } from './listing-details';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { propertyPriceHistory } from '../utils/price-history';

export interface ListingPatch {
  toVisit?: boolean;
  ownerNote?: string | null;
  visit?: VisitPatch;
  address?: ListingAddress;
  publicSale?: PublicSaleInput;
}

export type CardMode = ListingCategory | 'visits';

const FLAG_LABELS: Record<string, string> = {
  under_option: 'Sous option',
  sold: 'Vendu',
  new: 'Nouveau',
};

const PUBLIC_SALE_STATUS_LABELS: Record<string, string> = {
  ENDED: 'Terminée',
  SOLD: 'Vendue',
  WITHDRAWN: 'Retirée',
};

const ECAD_URL = 'https://www.minfin.fgov.be/ecad-web/#/?local=fr_BE';
const CADASTRAL_PARCELS_URL = 'https://eservices.minfin.fgov.be/geoservices/arcgis/rest/services/WMS/Cadastral_Layers/MapServer/11/query';

const STATUS_ACTIONS: Record<ListingStatus, ListingStatus[]> = {
  pending: ['oui', 'peutetre', 'non'],
  oui: ['peutetre', 'non'],
  peutetre: ['oui', 'non'],
  non: ['peutetre', 'oui'],
};

@Component({
  selector: 'app-card',
  standalone: true,
  imports: [FormsModule, DatePipe, NgClass, PricePipe, CommunePipe, MinutesPipe, Price, PebBadge, Badge, ListingSpecs, Dropdown],
  templateUrl: './card.html',
  styleUrl: './card.scss',
})
export class Card {
  readonly dates = DATE_FORMATS;
  readonly noTransitRoute = NO_TRANSIT_ROUTE;
  @Input({ required: true })
  set listing(value: Listing) {
    this._listing = value;
    if (this.savingAddress) this.savingAddress = this.editingAddress = false;
    this.ownerNoteDraft = value.ownerNote ?? '';
    this.priceHistory = propertyPriceHistory(value);
    this.onlineSince = [value, ...(value.groupHistory ?? [])].map((l) => l.firstSeenAt).reduce((a, b) => (new Date(b) < new Date(a) ? b : a));
    this.charges = chargesCover(value);
    this.costTooltip = costTooltip(value, this.locale);
    this.priceSpread = priceSpread(value, this.locale, this.sourcesService.labelOf);
    this.tags = listingTags(value, this.locale);
    this.transit = transitStops(value).map((t) => this.chip(t));
    this.shops = nearbyShops(value).map((t) => this.chip(t));
    const available = availablePanels(value);
    this.panels = NEARBY_PANELS.filter((p) => available.includes(p.id));
    const members = [value, ...(value.groupHistory ?? [])];
    const live = members.filter((l) => !l.removedAt);
    this.sourceLinks = [...new Map((live.length ? live : members).map((l) => [l.source, { label: this.sourcesService.label(l.source), url: l.url }])).values()];
    this.refreshSearches();
  }
  @Input({ required: true }) mode!: CardMode;

  @Output() statusChange = new EventEmitter<{ listing: Listing; status: ListingStatus }>();
  @Output() mergeRequest = new EventEmitter<Listing>();
  @Output() contactRequest = new EventEmitter<Listing>();
  @Output() answersRequest = new EventEmitter<Listing>();
  @Output() routeToggle = new EventEmitter<string>();
  @Input() activeRoutes: ReadonlySet<string> = new Set();
  @Input() panel: NearbyPanel = 'transport';
  @Output() panelChange = new EventEmitter<NearbyPanel>();
  @Output() historyOpen = new EventEmitter<Listing>();
  @Output() showOnMap = new EventEmitter<{ listing: Listing; route?: string }>();
  @Output() listingChange = new EventEmitter<{ listing: Listing; patch: ListingPatch }>();

  readonly unknownAgency = UNKNOWN_AGENCY;

  ownerNoteDraft = '';
  searchesTitle = '';
  priceHistory: PriceHistoryEntry[] = [];
  charges: ReturnType<typeof chargesCover> = { included: [], onTop: [], unknown: [] };
  costTooltip = '';
  priceSpread: PriceSpread | null = null;
  tags: string[] = [];
  transit: (NearbyPlace & { chip: SafeHtml })[] = [];
  shops: (NearbyPlace & { chip: SafeHtml })[] = [];
  panels: { id: NearbyPanel; label: string }[] = [];
  readonly stopChipClass = STOP_CHIP_CLASS;
  sourceLinks: { label: string; url: string }[] = [];
  onlineSince = '';
  showHistory = false;
  editingNote = false;
  editingAddress = false;
  editingSale = false;
  searchingAddress = false;
  savingAddress = false;
  places: (AddressMatch & { id: string })[] = [];
  private addressSearch?: ReturnType<typeof setTimeout>;

  private _listing!: Listing;
  private preferred = new Map<string, CommuteMode[]>();

  constructor(
    private readonly searchesService: SearchesService,
    private readonly sourcesService: SourcesService,
    private readonly confirm: ConfirmService,
    @Inject(LOCALE_ID) private readonly locale: string,
    destroyRef: DestroyRef,
    private readonly destinationsService: DestinationsService,
    private readonly sanitizer: DomSanitizer,
  ) {
    void destinationsService.all().then((all) => (this.preferred = new Map(all.map((d) => [d.id, d.preferred ?? []]))));
    searchesService.changes.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => this.refreshSearches());
  }

  async openCadastre(): Promise<void> {
    const tab = window.open('', '_blank');
    const params = new URLSearchParams({
      f: 'json',
      geometry: `${this.listing.longitude},${this.listing.latitude}`,
      geometryType: 'esriGeometryPoint',
      inSR: '4326',
      outFields: 'CaPaKey',
      returnGeometry: 'false',
    });
    const capakey = await fetch(`${CADASTRAL_PARCELS_URL}?${params}`, { signal: AbortSignal.timeout(5000) })
      .then((response) => response.json())
      .then((body) => body.features?.[0]?.attributes?.CaPaKey as string | undefined)
      .catch(() => undefined);
    if (tab) tab.location.href = capakey ? `${ECAD_URL}&capakey=${encodeURIComponent(capakey)}` : ECAD_URL;
  }

  setStatus(status: ListingStatus): void {
    this.statusChange.emit({ listing: this.listing, status });
  }

  async toggleToVisit(): Promise<void> {
    const visiting = !!this.listing.visit;
    if (visiting && !(await this.confirm.confirm('Ne plus suivre ce bien ?', 'L’étape, les visites et la checklist seront supprimées. Cette action est irréversible.', 'danger', 'Retirer'))) return;
    this.listingChange.emit({ listing: this.listing, patch: { toVisit: !visiting } });
  }

  get visitStageLabel(): string | null {
    const visit = this.listing.visit;
    return visit ? visitLabel(visitProgress(visit), this.listing.transaction) : null;
  }

  get visitWhen(): string | null {
    const visit = this.listing.visit;
    if (!visit) return null;
    const progress = visitProgress(visit);
    const at = progress === 'visite_prevue' ? nextAppointment(visit)?.at : progress === 'visite' ? lastAppointment(visit)?.at : null;
    if (!at) return null;
    const count = progress === 'visite' ? visit.appointments.filter((a) => a.at && a.at <= at).length : 0;
    return (count > 1 ? `${count}× · ` : '') + formatVisitDate(at, this.locale);
  }

  saveOwnerNote(): void {
    const note = this.ownerNoteDraft.trim() || null;
    if (!note) this.editingNote = false;
    if (note === this.listing.ownerNote) return;
    this.listingChange.emit({ listing: this.listing, patch: { ownerNote: note } });
  }

  searchAddress(query: string): void {
    clearTimeout(this.addressSearch);
    this.addressSearch = setTimeout(async () => {
      this.searchingAddress = true;
      try {
        const postalCode = /\b\d{4}\b/.test(query) ? '' : (this.listing.postalCode ?? '');
        this.places = (await this.destinationsService.search(`${query} ${postalCode}`.trim())).filter((p) => p.street).map((p) => ({ ...p, id: p.address }));
      } finally {
        this.searchingAddress = false;
      }
    }, 400);
  }

  get saleIncomplete(): boolean {
    const sale = this.publicSale;
    return this.mode !== 'removed' && !!sale && (!sale.url || !sale.startAt || !sale.endAt);
  }

  localDateTime(iso: string | null): string {
    if (!iso) return '';
    const date = new Date(iso);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }

  saveSale(change: PublicSaleInput): void {
    const [[key, value]] = Object.entries(change) as [keyof PublicSaleInput, string | null][];
    const next = key === 'url' ? value?.trim() || null : value ? new Date(value).toISOString() : null;
    if (next === (this.publicSale?.[key] ?? null)) return;
    this.listingChange.emit({ listing: this.listing, patch: { publicSale: { [key]: next } } });
  }

  saveAddress(place: AddressMatch | undefined): void {
    if (!place?.street) return;
    this.savingAddress = true;
    const { street, houseNumber, postalCode, lat, lon } = place;
    this.listingChange.emit({ listing: this.listing, patch: { address: { street, houseNumber, postalCode, lat, lon } } });
  }

  historyDotClass(status: ListingStatus): string {
    return LISTING_STATUSES[status].classes.pinBg;
  }

  historyStatusLabel(status: ListingStatus): string {
    return LISTING_STATUSES[status].label;
  }

  private refreshSearches(): void {
    const ids = this.listing.searchIds ?? [];
    const searches = this.searchesService.searches.filter((s) => ids.includes(s.id));
    this.searchesTitle = searches.length ? `Recherches : ${searches.map((s) => (s.active ? s.name : `${s.name} (inactive)`)).join(', ')}` : '';
  }

  get listing(): Listing {
    return this._listing;
  }

  get flagLabel(): string | null {
    if (!this.listing.flagMain) return null;
    return FLAG_LABELS[this.listing.flagMain] ?? this.listing.flagMain;
  }

  get publicSale(): PublicSale | null {
    const sale = this.listing.publicSale;
    if (sale && (sale.url || sale.status || sale.endAt)) return sale;
    return this.listing.isAuction ? { url: null, status: null, startAt: null, endAt: null, currentPrice: null, finalPrice: null, ...sale } : null;
  }

  get publicSaleLabel(): string | null {
    const sale = this.listing.publicSale;
    if (!sale) return null;
    if (sale.status && PUBLIC_SALE_STATUS_LABELS[sale.status]) return PUBLIC_SALE_STATUS_LABELS[sale.status];
    const now = new Date().toISOString();
    if (sale.startAt && now < sale.startAt) return 'À venir';
    if (sale.endAt && now < sale.endAt) return 'En cours';
    if (sale.endAt) return 'Prix final en attente';
    return 'Dates inconnues';
  }

  get publicSalePrice(): { value: number; label: string } | null {
    const sale = this.listing.publicSale;
    if (sale?.finalPrice != null) return { value: sale.finalPrice, label: 'Prix final' };
    if (sale?.currentPrice != null && this.publicSaleLabel === 'En cours') return { value: sale.currentPrice, label: 'Offre actuelle' };
    return null;
  }

  get address(): string {
    const { street, houseNumber, postalCode, locality } = this.listing;
    return street ? `${street} ${houseNumber ?? ''}, ${postalCode} ${locality}`.replace(' ,', ',') : 'Adresse non communiquée';
  }

  get answerCount(): number {
    return Object.keys(this.listing.answers ?? {}).length;
  }

  get canEditNote(): boolean {
    return this.mode === 'oui' || this.mode === 'peutetre' || this.mode === 'visits';
  }

  timeClass(commute: ListingCommute, mode: CommuteMode): string {
    const preferred = this.preferred.get(commute.destinationId)?.includes(mode) ? 'font-semibold text-blue-600 hover:text-blue-800' : 'hover:text-gray-900';
    return this.activeRoutes.has(tripRoute(commute.destinationId, mode)) ? `${preferred} rounded bg-blue-100 px-1` : preferred;
  }

  get routesClickable(): boolean {
    return this.routeToggle.observed || (this.showOnMap.observed && this.listing.latitude !== null);
  }

  openTrip(event: Event, commute: ListingCommute, mode: CommuteMode): void {
    if (!this.routesClickable) return;
    event.preventDefault();
    this.openRoute(tripRoute(commute.destinationId, mode));
  }

  openRoute(route: string): void {
    if (this.routeToggle.observed) this.routeToggle.emit(route);
    else if (this.routesClickable) this.showOnMap.emit({ listing: this.listing, route });
  }

  readonly stopRoute = stopRoute;

  get shownPanel(): NearbyPanel | null {
    return resolvePanel(this.listing, this.panel);
  }

  selectPanel(panel: NearbyPanel): void {
    this.panel = panel;
    this.panelChange.emit(panel);
  }

  private chip(place: NearbyPlace): NearbyPlace & { chip: SafeHtml } {
    return { ...place, chip: this.sanitizer.bypassSecurityTrustHtml(stopChipContent(place.icon, place.stop)) };
  }

  directionsUrl(commute: ListingCommute, travelmode: 'transit' | 'bicycling' | 'driving'): string {
    const [, to] = (commute.route ?? '').split(';');
    const [lon, lat] = (to ?? '').split(',');
    const params = new URLSearchParams({ api: '1', origin: `${this.listing.latitude},${this.listing.longitude}`, destination: lat ? `${lat},${lon}` : commute.label, travelmode });
    return `https://www.google.com/maps/dir/?${params}`;
  }

  get statusBorderClass(): string {
    return LISTING_STATUSES[this.listing.status].classes.border;
  }

  get statusActions(): { status: ListingStatus; label: string; button: string }[] {
    if (this.mode === 'removed' || this.listing.removedAt) return [];
    const from = this.mode === 'visits' ? this.listing.status : this.mode;
    return STATUS_ACTIONS[from].map((status) => ({ status, label: LISTING_STATUSES[status].label, button: LISTING_STATUSES[status].classes.button }));
  }
}

