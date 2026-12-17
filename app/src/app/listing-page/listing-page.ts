import { DatePipe, NgClass } from '@angular/common';
import { Component, HostListener, Inject, Input, LOCALE_ID, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { VisitPanel } from '../listings/visit-panel/visit-panel';
import { Badge } from '../shared/badge/badge';
import { LISTING_STATUSES } from '../shared/constants/listing-statuses';
import { visitStage } from '../shared/constants/visit-stages';
import { AdSnapshot, Listing, ListingStatus, SOURCE_LABELS, VisitPatch } from '../shared/models/listing.model';
import { PebBadge } from '../shared/peb-badge/peb-badge';
import { PricePipe } from '../shared/pipes/price.pipe';
import { Price } from '../shared/price/price';
import { ListingsService } from '../shared/services/listings.service';
import { availabilityLabel, chargesCover, floorLabel, listingDetailRows, priceSpread, transitStops } from '../shared/utils/listing-details';
import { propertyPriceHistory } from '../shared/utils/price-history';

export function listingIdFromPath(path: string): string | null {
  const match = path.match(/^\/annonce\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * One listing on a page of its own: the kept copy of the ad (photos, full text, every fact), what this app adds
 * (true cost, commute, visit, notes), and links to the ad on each site.
 */
@Component({
  selector: 'app-listing-page',
  imports: [DatePipe, NgClass, FormsModule, PricePipe, Price, PebBadge, Badge, VisitPanel],
  templateUrl: './listing-page.html',
})
export class ListingPage implements OnInit {
  @Input({ required: true }) id!: string;

  listing: Listing | null = null;
  ads: AdSnapshot[] = [];
  error: string | null = null;
  pictures: string[] = [];
  pictureIndex = 0;
  zoomed = false;
  ownerNoteDraft = '';

  readonly sourceLabels = SOURCE_LABELS;
  readonly statuses = (['oui', 'peutetre', 'non'] as const).map((status) => ({ status, ...LISTING_STATUSES[status] }));

  constructor(
    private readonly listingsService: ListingsService,
    @Inject(LOCALE_ID) private readonly locale: string,
  ) { }

  async ngOnInit(): Promise<void> {
    try {
      const { listing, ads } = await this.listingsService.page(this.id);
      this.ads = ads;
      this.show(listing);
      document.title = `${listing.title} - Immo Tracker`;
    } catch {
      this.error = 'Annonce introuvable, ou le serveur ne tourne pas.';
    }
  }

  /** The text to read: the longest description among the sites' copies. */
  get description(): string {
    return [...this.ads].sort((a, b) => b.description.length - a.description.length)[0]?.description ?? '';
  }

  /** Shown in the side card already. */
  private static readonly MONEY_ROWS = new Set(['Charges', 'Total / mois', 'Coût réel estimé', 'Charges selon l’annonce']);

  get detailRows() {
    return this.listing ? listingDetailRows(this.listing, this.locale).filter((row) => !ListingPage.MONEY_ROWS.has(row.label)) : [];
  }

  /** The few facts that decide a flat, as chips under the title. */
  get keyFacts(): string[] {
    const l = this.listing;
    if (!l) return [];
    return [
      l.bedroomCount === 0 ? 'Studio' : l.bedroomCount != null ? `${l.bedroomCount} chambre${l.bedroomCount > 1 ? 's' : ''}` : null,
      l.netHabitableSurface ? `${l.netHabitableSurface} m²` : null,
      floorLabel(l.floor),
      l.peb ? `PEB ${l.peb}` : null,
      l.isFurnished ? 'Meublé' : null,
      l.hasTerrace ? 'Terrasse' : null,
      l.hasGarden ? 'Jardin' : null,
      availabilityLabel(l, this.locale),
    ].filter((fact): fact is string => !!fact);
  }

  get transit() {
    return this.listing ? transitStops(this.listing) : [];
  }

  get charges() {
    return this.listing ? chargesCover(this.listing) : null;
  }

  get priceSpread() {
    return this.listing ? priceSpread(this.listing, this.locale) : null;
  }

  get priceHistory() {
    return this.listing ? propertyPriceHistory(this.listing) : [];
  }

  get statusInfo() {
    return this.listing ? LISTING_STATUSES[this.listing.status] : null;
  }

  get visitStage() {
    return visitStage(this.listing?.visit?.stage);
  }

  /** Each site the flat was seen on, live ones first, with its link. */
  get siteLinks(): { label: string; url: string; gone: boolean }[] {
    if (!this.listing) return [];
    const members = [this.listing, ...(this.listing.groupHistory ?? [])];
    return members
      .map((l) => ({ label: SOURCE_LABELS[l.source], url: l.url, gone: !!l.removedAt }))
      .sort((a, b) => Number(a.gone) - Number(b.gone));
  }

  get address(): string {
    const l = this.listing;
    if (!l) return '';
    const street = [l.street, l.houseNumber].filter(Boolean).join(' ');
    return [street, [l.postalCode, l.locality].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  }

  get mapUrl(): string | null {
    const l = this.listing;
    return l?.latitude != null && l.longitude != null ? `https://www.openstreetmap.org/?mlat=${l.latitude}&mlon=${l.longitude}#map=17/${l.latitude}/${l.longitude}` : null;
  }

  get backUrl(): string {
    return this.listing ? `/${LISTING_STATUSES[this.listing.removedAt ? 'removed' : this.listing.status].slug}` : '/';
  }

  /** Back to the list as it was (filters, page), when we came from it. */
  back(event: MouseEvent): void {
    if (document.referrer.startsWith(window.location.origin) && history.length > 1) {
      event.preventDefault();
      history.back();
    }
  }

  showPicture(index: number): void {
    const count = this.pictures.length;
    if (count) this.pictureIndex = (index + count) % count;
  }

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    if ((event.target as HTMLElement)?.closest('input, textarea, select')) return;
    if (event.key === 'ArrowRight') this.showPicture(this.pictureIndex + 1);
    else if (event.key === 'ArrowLeft') this.showPicture(this.pictureIndex - 1);
    else if (event.key === 'Escape') this.zoomed = false;
  }

  async setStatus(status: ListingStatus): Promise<void> {
    await this.save({ status });
  }

  async changeVisit(visit: VisitPatch | null): Promise<void> {
    await this.save({ visit });
  }

  async saveOwnerNote(): Promise<void> {
    const note = this.ownerNoteDraft.trim() || null;
    if (this.listing && note !== this.listing.ownerNote) await this.save({ ownerNote: note });
  }

  private async save(patch: Parameters<ListingsService['update']>[1]): Promise<void> {
    if (!this.listing) return;
    try {
      this.show(await this.listingsService.update(this.listing.id, patch));
    } catch {
      this.error = 'Échec de l’enregistrement, réessaie.';
    }
  }

  private show(listing: Listing): void {
    this.listing = listing;
    this.ownerNoteDraft = listing.ownerNote ?? '';
    // The site with the most photos, else the list picture.
    const best = [...this.ads].sort((a, b) => b.pictures.length - a.pictures.length)[0];
    this.pictures = best?.pictures.length ? best.pictures : listing.pictureUrl ? [listing.pictureUrl] : [];
    this.pictureIndex = Math.min(this.pictureIndex, Math.max(0, this.pictures.length - 1));
  }
}
