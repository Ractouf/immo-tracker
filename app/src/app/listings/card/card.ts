import { DatePipe, NgClass } from '@angular/common';
import { Component, DestroyRef, EventEmitter, Input, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Badge } from '../../shared/badge/badge';
import { ListingSpecs } from '../../shared/listing-specs/listing-specs';
import { UNKNOWN_AGENCY } from '../../shared/constants/agencies';
import { LISTING_STATUSES, ListingCategory } from '../../shared/constants/listing-statuses';
import { Listing, ListingStatus, PriceHistoryEntry, PublicSale } from '../../shared/models/listing.model';
import { PebBadge } from '../../shared/peb-badge/peb-badge';
import { PricePipe } from '../../shared/pipes/price.pipe';
import { Price } from '../../shared/price/price';
import { ImmowebSearchesService } from '../../shared/services/immoweb-searches.service';
import { propertyPriceHistory } from '../../shared/utils/price-history';

export interface ListingPatch {
  toVisit?: boolean;
  ownerNote?: string | null;
}

export type CardMode = ListingCategory | 'detail';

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
  imports: [FormsModule, DatePipe, NgClass, PricePipe, Price, PebBadge, Badge, ListingSpecs],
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
  onlineSince = '';
  showHistory = false;
  editingNote = false;

  private _listing!: Listing;

  constructor(private readonly immowebSearchesService: ImmowebSearchesService, destroyRef: DestroyRef) {
    immowebSearchesService.changes.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => this.refreshSearches());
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
    const capakey = await fetch(`${CADASTRAL_PARCELS_URL}?${params}`)
      .then((response) => response.json())
      .then((body) => body.features?.[0]?.attributes?.CaPaKey as string | undefined)
      .catch(() => undefined);
    if (tab) tab.location.href = capakey ? `${ECAD_URL}&capakey=${encodeURIComponent(capakey)}` : ECAD_URL;
  }

  setStatus(status: ListingStatus): void {
    this.statusChange.emit({ listing: this.listing, status });
  }

  toggleToVisit(): void {
    this.listingChange.emit({ listing: this.listing, patch: { toVisit: !this.listing.toVisit } });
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
    const searches = this.immowebSearchesService.searches.filter((s) => ids.includes(s.id));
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
    return sale && (sale.url || sale.status || sale.endAt) ? sale : null;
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

  get canEditNote(): boolean {
    return this.mode === 'oui' || this.mode === 'peutetre';
  }

  get statusLabel(): string {
    return LISTING_STATUSES[this.listing.status].label;
  }

  get statusBorderClass(): string {
    return LISTING_STATUSES[this.listing.status].classes.border;
  }

  get statusActions(): { status: ListingStatus; label: string; button: string }[] {
    if (this.mode === 'removed' || this.mode === 'detail') return [];
    return STATUS_ACTIONS[this.mode].map((status) => ({ status, label: LISTING_STATUSES[status].label, button: LISTING_STATUSES[status].classes.button }));
  }
}
