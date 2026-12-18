import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { Listing, ListingStatus } from '../../shared/models/listing.model';
import { ListingsStore } from '../../shared/services/listings-store.service';
import { Card } from '../../shared/card/card';
import { EmptyState } from '../../shared/empty-state/empty-state';

export type SwipeDecision = Extract<ListingStatus, 'oui' | 'non' | 'peutetre'>;

const THRESHOLD = 110;
const FLY_MS = 250;

@Component({
  selector: 'app-swipe-deck',
  imports: [Card, EmptyState],
  templateUrl: './swipe-deck.html',
})
export class SwipeDeck {
  @Input({ required: true })
  set listings(value: Listing[]) {
    this.deck = value;
    const top = value[0]?.id;
    if (top !== this.topId) {
      this.topId = top;
      this.dx = this.dy = 0;
      this.flying = false;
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

  private topId?: string;
  private start: { x: number; y: number; moved: boolean; target: HTMLElement; pointerId: number } | null = null;

  constructor(readonly store: ListingsStore) { }

  get current(): Listing | undefined {
    return this.deck[0];
  }

  get next(): Listing | undefined {
    return this.deck[1];
  }

  get transform(): string {
    return `translate(${this.dx}px, ${this.dy}px) rotate(${this.dx / 18}deg)`;
  }

  lean(direction: SwipeDecision): number {
    const away = direction === 'oui' ? this.dx : direction === 'non' ? -this.dx : Math.abs(this.dx) < -this.dy ? -this.dy : 0;
    return Math.max(0, Math.min(1, away / THRESHOLD));
  }

  onPointerDown(event: PointerEvent): void {
    if (this.flying || !this.current || event.button !== 0 || (event.target as HTMLElement).closest('button, input, textarea, app-dropdown')) return;
    this.start = { x: event.clientX, y: event.clientY, moved: false, target: event.currentTarget as HTMLElement, pointerId: event.pointerId };
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.start) return;
    this.dx = event.clientX - this.start.x;
    this.dy = Math.min(0, event.clientY - this.start.y);
    if (!this.start.moved && Math.hypot(this.dx, this.dy) > 6) {
      this.start.moved = true;
      this.dragging = true;
      this.start.target.setPointerCapture(this.start.pointerId);
    }
  }

  onPointerUp(): void {
    if (!this.start) return;
    const { moved } = this.start;
    this.start = null;
    this.dragging = false;
    if (!moved) {
      this.dx = this.dy = 0;
      return;
    }
    if (this.dx > THRESHOLD) this.choose('oui');
    else if (this.dx < -THRESHOLD) this.choose('non');
    else if (this.dy < -THRESHOLD && Math.abs(this.dx) < -this.dy) this.choose('peutetre');
    else this.dx = this.dy = 0;
  }

  choose(status: ListingStatus): void {
    if (status === 'pending') return;
    const listing = this.current;
    if (!listing || this.flying) return;
    this.flying = true;
    const width = window.innerWidth;
    this.dx = status === 'oui' ? width : status === 'non' ? -width : 0;
    this.dy = status === 'peutetre' ? -window.innerHeight : this.dy;
    setTimeout(() => this.decide.emit({ listing, status }), FLY_MS);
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
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }
}
