import { DatePipe, NgClass } from '@angular/common';
import { Component, DestroyRef, EventEmitter, Inject, Input, LOCALE_ID, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Badge } from '../../shared/badge/badge';
import { ListingSpecs } from '../../shared/listing-specs/listing-specs';
import { UNKNOWN_AGENCY } from '../../shared/constants/agencies';
import { LISTING_STATUSES, ListingCategory } from '../../shared/constants/listing-statuses';
import { Listing, ListingStatus, PriceHistoryEntry, PublicSale, SOURCE_LABELS, VisitPatch } from '../../shared/models/listing.model';
import { PebBadge } from '../../shared/peb-badge/peb-badge';
import { PricePipe } from '../../shared/pipes/price.pipe';
import { Price } from '../../shared/price/price';
import { SearchesService } from '../../shared/services/searches.service';
import { visitStage } from '../../shared/constants/visit-stages';
import { PriceSpread, chargesCover, costTooltip, listingDetailRows, listingTags, priceSpread, transitStops } from '../../shared/utils/listing-details';
import { propertyPriceHistory } from '../../shared/utils/price-history';
import { VisitPanel } from '../visit-panel/visit-panel';

export interface ListingPatch {
  toVisit?: boolean;
  ownerNote?: string | null;
  visit?: VisitPatch | null;
}

export type CardMode = ListingCategory | 'detail' | 'visits';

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
  imports: [FormsModule, DatePipe, NgClass, PricePipe, Price, PebBadge, Badge, VisitPanel, ListingSpecs],
  templateUrl: './card.html',
  styleUrl: './card.scss',
})
export class Card {
  @Input({ required: true })
  set listing(value: Listing) {
    this._listing = value;
    this.ownerNoteDraft = value.ownerNote ?? '';
    this.priceHistory = propertyPriceHistory(value);
    this.onlineSince = [value, ...(value.groupHistory ?? [])].map((l) => l.firstSeenAt).reduce((a, b) => (new Date(b) < new Date(a) ? b : a));
    this.charges = chargesCover(value);
    this.costTooltip = costTooltip(value, this.locale);
    this.priceSpread = priceSpread(value, this.locale);
    this.tags = listingTags(value, this.locale);
    this.detailRows = listingDetailRows(value, this.locale);
    this.transit = transitStops(value);
    // One link per site the property is live on (merged listings from other sites included).
    const live = [value, ...(value.groupHistory ?? [])].filter((l) => !l.removedAt);
    this.sourceLinks = [...new Map(live.map((l) => [l.source, { label: SOURCE_LABELS[l.source], url: l.url }])).values()];
    this.refreshSearches();
  }
  @Input({ required: true }) mode!: CardMode;

  @Output() statusChange = new EventEmitter<{ listing: Listing; status: ListingStatus }>();
  @Output() mergeRequest = new EventEmitter<Listing>();
  @Output() historyOpen = new EventEmitter<Listing>();
  @Output() showOnMap = new EventEmitter<Listing>();
  @Output() listingChange = new EventEmitter<{ listing: Listing; patch: ListingPatch }>();

  readonly unknownAgency = UNKNOWN_AGENCY;

  ownerNoteDraft = '';
  searchesTitle = '';
  priceHistory: PriceHistoryEntry[] = [];
  charges: ReturnType<typeof chargesCover> = { included: [], onTop: [], unknown: [] };
  costTooltip = '';
  /** The flat's ads online ask different rents. */
  priceSpread: PriceSpread | null = null;
  tags: string[] = [];
  detailRows: { label: string; value: string }[] = [];
  transit: ReturnType<typeof transitStops> = [];
  sourceLinks: { label: string; url: string }[] = [];
  onlineSince = '';
  showHistory = false;
  editingNote = false;

  private _listing!: Listing;

  constructor(
    private readonly searchesService: SearchesService,
    @Inject(LOCALE_ID) private readonly locale: string,
    destroyRef: DestroyRef,
  ) {
    searchesService.changes.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => this.refreshSearches());
  }

  /** Opens the parcel on the federal cadastre (CadGIS), found from the listing's coordinates. */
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
    const capakey = await fetch(`${CADASTRAL_PARCELS_URL}?${params}`)
      .then((response) => response.json())
      .then((body) => body.features?.[0]?.attributes?.CaPaKey as string | undefined)
      .catch(() => undefined);
    if (tab) tab.location.href = capakey ? `${ECAD_URL}&capakey=${encodeURIComponent(capakey)}` : ECAD_URL;
  }

  setStatus(status: ListingStatus): void {
    this.statusChange.emit({ listing: this.listing, status });
  }

  startVisit(): void {
    this.listingChange.emit({ listing: this.listing, patch: { visit: {} } });
  }

  changeVisit(visit: VisitPatch | null): void {
    this.listingChange.emit({ listing: this.listing, patch: { visit } });
  }

  get visitStage() {
    return visitStage(this.listing.visit?.stage);
  }

  /** The visit date as "lun. 21/12 à 18:30", for the card's top line. */
  get visitWhen(): string | null {
    const at = this.listing.visit?.at;
    if (!at) return null;
    const date = new Date(at);
    const day = date.toLocaleDateString(this.locale, { weekday: 'short', day: '2-digit', month: '2-digit' });
    return at.includes('T') ? `${day} à ${date.toLocaleTimeString(this.locale, { hour: '2-digit', minute: '2-digit' })}` : day;
  }

  saveOwnerNote(): void {
    const note = this.ownerNoteDraft.trim() || null;
    if (!note) this.editingNote = false;
    if (note === this.listing.ownerNote) return;
    this.listingChange.emit({ listing: this.listing, patch: { ownerNote: note } });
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

  /** The listing's own page in this app; the sites are linked from there and from the card. */
  get pageUrl(): string {
    return `/annonce/${encodeURIComponent(this.listing.id)}`;
  }

  get flagLabel(): string | null {
    if (!this.listing.flagMain) return null;
    return FLAG_LABELS[this.listing.flagMain] ?? this.listing.flagMain;
  }

  get publicSale(): PublicSale | null {
    const sale = this.listing.publicSale;
    return sale && (sale.url || this.publicSaleLabel) ? sale : null;
  }

  get publicSaleLabel(): string | null {
    const sale = this.listing.publicSale;
    if (!sale) return null;
    if (sale.status && PUBLIC_SALE_STATUS_LABELS[sale.status]) return PUBLIC_SALE_STATUS_LABELS[sale.status];
    const now = new Date().toISOString();
    if (sale.startAt && now < sale.startAt) return 'À venir';
    if (sale.endAt && now < sale.endAt) return 'En cours';
    if (sale.endAt) return 'Prix final en attente';
    return null;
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

  get canEditNote(): boolean {
    return this.mode === 'oui' || this.mode === 'peutetre' || this.mode === 'visits';
  }

  get statusLabel(): string {
    return LISTING_STATUSES[this.listing.status].label;
  }

  /** The status colour only where cards of several statuses mix: in a status's own tab it says nothing. */
  get statusBorderClass(): string {
    if (this.mode === this.listing.status) return 'border-gray-200';
    return LISTING_STATUSES[this.listing.status].classes.border;
  }

  get statusActions(): { status: ListingStatus; label: string; button: string }[] {
    if (this.mode === 'removed' || this.mode === 'detail' || this.listing.removedAt) return [];
    const from = this.mode === 'visits' ? this.listing.status : this.mode;
    return STATUS_ACTIONS[from].map((status) => ({ status, label: LISTING_STATUSES[status].label, button: LISTING_STATUSES[status].classes.button }));
  }
}
