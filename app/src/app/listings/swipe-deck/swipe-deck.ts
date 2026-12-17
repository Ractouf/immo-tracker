import { NgClass } from '@angular/common';
import { Component, EventEmitter, HostListener, Inject, Input, LOCALE_ID, Output } from '@angular/core';
import { Badge } from '../../shared/badge/badge';
import { Listing, ListingStatus } from '../../shared/models/listing.model';
import { PebBadge } from '../../shared/peb-badge/peb-badge';
import { PricePipe } from '../../shared/pipes/price.pipe';
import { ListingsService } from '../../shared/services/listings.service';
import { availabilityLabel, chargesCover, floorLabel, priceSpread } from '../../shared/utils/listing-details';

/** Right = Oui, left = Non, up = keep in Peut-être (seen). */
export type SwipeDecision = Extract<ListingStatus, 'oui' | 'non' | 'peutetre'>;

const THRESHOLD = 110;
const FLY_MS = 250;

/**
 * One listing at a time, big photos first: drag the card (mouse or finger) or use the arrow keys to decide.
 * Tapping the photo's left or right side browses its pictures.
 */
@Component({
  selector: 'app-swipe-deck',
  imports: [NgClass, PricePipe, PebBadge, Badge],
  templateUrl: './swipe-deck.html',
})
export class SwipeDeck {
  @Input({ required: true })
  set listings(value: Listing[]) {
    this.deck = value;
    const top = value[0]?.id;
    if (top !== this.topId) {
      this.topId = top;
      this.pictureIndex = 0;
      this.dx = this.dy = 0;
      this.flying = false;
      for (const listing of value.slice(0, 3)) this.loadPictures(listing);
    }
  }
  @Input() canUndo = false;
  @Output() decide = new EventEmitter<{ listing: Listing; status: SwipeDecision }>();
  @Output() undo = new EventEmitter<void>();

  deck: Listing[] = [];
  dx = 0;
  dy = 0;
  dragging = false;
  flying = false;
  pictureIndex = 0;

  private topId?: string;
  private start: { x: number; y: number; moved: boolean } | null = null;
  private readonly pictures = new Map<string, string[]>();

  constructor(
    private readonly listingsService: ListingsService,
    @Inject(LOCALE_ID) private readonly locale: string,
  ) { }

  get current(): Listing | undefined {
    return this.deck[0];
  }

  get next(): Listing | undefined {
    return this.deck[1];
  }

  picturesOf(listing: Listing): string[] {
    return this.pictures.get(listing.id) ?? (listing.pictureUrl ? [listing.pictureUrl] : []);
  }

  get transform(): string {
    return `translate(${this.dx}px, ${this.dy}px) rotate(${this.dx / 18}deg)`;
  }

  /** Which way the card leans, for the OUI / NON / PEUT-ÊTRE stamp: 0 to 1. */
  lean(direction: SwipeDecision): number {
    const away = direction === 'oui' ? this.dx : direction === 'non' ? -this.dx : Math.abs(this.dx) < -this.dy ? -this.dy : 0;
    return Math.max(0, Math.min(1, away / THRESHOLD));
  }

  facts(listing: Listing): string[] {
    return [
      listing.bedroomCount === 0 ? 'Studio' : listing.bedroomCount != null ? `${listing.bedroomCount} ch.` : null,
      listing.netHabitableSurface ? `${listing.netHabitableSurface} m²` : null,
      floorLabel(listing.floor),
      availabilityLabel(listing, this.locale),
      listing.isFurnished ? 'Meublé' : null,
      listing.hasTerrace ? 'Terrasse' : null,
      listing.hasGarden ? 'Jardin' : null,
    ].filter((f): f is string => !!f);
  }

  chargesLine(listing: Listing): string | null {
    const { included, onTop } = chargesCover(listing);
    const parts = [included.length ? `compris : ${included.join(', ')}` : null, onTop.length ? `en plus : ${onTop.join(', ')}` : null].filter(Boolean);
    return parts.length ? `Charges ${parts.join(' · ')}` : null;
  }

  commuteLine(listing: Listing): string | null {
    const c = listing.commute?.[0];
    if (!c) return null;
    return `${c.label} : ${c.transitMinutes === null ? '> 2 h' : c.transitMinutes + ' min'} en transports${c.bikeMinutes !== null ? `, ${c.bikeMinutes} min à vélo` : ''}`;
  }

  spread(listing: Listing) {
    return priceSpread(listing, this.locale);
  }

  pageUrl(listing: Listing): string {
    return `/annonce/${encodeURIComponent(listing.id)}`;
  }

  onPointerDown(event: PointerEvent): void {
    if (this.flying || !this.current || (event.target as HTMLElement).closest('a, button')) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.start = { x: event.clientX, y: event.clientY, moved: false };
    this.dragging = true;
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.start) return;
    this.dx = event.clientX - this.start.x;
    this.dy = Math.min(0, event.clientY - this.start.y);
    if (Math.hypot(this.dx, this.dy) > 6) this.start.moved = true;
  }

  onPointerUp(event: PointerEvent): void {
    if (!this.start) return;
    const { moved } = this.start;
    this.start = null;
    this.dragging = false;
    if (!moved) {
      // A tap: left or right third of the photo browses it.
      const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
      const onPhoto = (event.target as HTMLElement).closest('[data-photo]');
      if (onPhoto) this.showPicture(this.pictureIndex + (event.clientX - box.left < box.width / 3 ? -1 : event.clientX - box.left > (box.width * 2) / 3 ? 1 : 0));
      this.dx = this.dy = 0;
      return;
    }
    if (this.dx > THRESHOLD) this.choose('oui');
    else if (this.dx < -THRESHOLD) this.choose('non');
    else if (this.dy < -THRESHOLD && Math.abs(this.dx) < -this.dy) this.choose('peutetre');
    else this.dx = this.dy = 0;
  }

  /** Throws the card off screen, then reports the decision. */
  choose(status: SwipeDecision): void {
    const listing = this.current;
    if (!listing || this.flying) return;
    this.flying = true;
    const width = window.innerWidth;
    this.dx = status === 'oui' ? width : status === 'non' ? -width : 0;
    this.dy = status === 'peutetre' ? -window.innerHeight : this.dy;
    setTimeout(() => this.decide.emit({ listing, status }), FLY_MS);
  }

  showPicture(index: number): void {
    const count = this.current ? this.picturesOf(this.current).length : 0;
    if (count) this.pictureIndex = (index + count) % count;
  }

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    if ((event.target as HTMLElement)?.closest('input, textarea, select') || event.metaKey || event.ctrlKey || event.altKey) return;
    const actions: Record<string, () => void> = {
      ArrowRight: () => this.choose('oui'),
      ArrowLeft: () => this.choose('non'),
      ArrowUp: () => this.choose('peutetre'),
      Backspace: () => this.canUndo && this.undo.emit(),
      z: () => this.canUndo && this.undo.emit(),
      ' ': () => this.showPicture(this.pictureIndex + 1),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }

  private async loadPictures(listing: Listing): Promise<void> {
    if (this.pictures.has(listing.id)) return;
    this.pictures.set(listing.id, this.picturesOf(listing));
    try {
      const { ads } = await this.listingsService.page(listing.id);
      const best = [...ads].sort((a, b) => b.pictures.length - a.pictures.length)[0];
      if (best?.pictures.length) this.pictures.set(listing.id, best.pictures);
    } catch {
      // The list picture stays.
    }
  }
}
