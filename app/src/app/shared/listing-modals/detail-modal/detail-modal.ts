import { Component, EventEmitter, Input, Output } from '@angular/core';
import { BackdropCloseDirective } from '../../directives/backdrop-close.directive';
import { SaveState } from '../../enums/save-state.enum';
import { Listing, ListingStatus } from '../../models/listing.model';
import { ListingsStore } from '../../services/listings-store.service';
import { ListingsService } from '../../services/listings.service';
import { Card, CardMode, ListingPatch } from '../../card/card';
import { ConfirmService } from '../../confirm/confirm.service';

@Component({
  selector: 'app-detail-modal',
  imports: [BackdropCloseDirective, Card],
  templateUrl: './detail-modal.html',
})
export class DetailModal {
  @Input({ required: true }) listing!: Listing;
  @Input() canUnlink = true;
  @Output() close = new EventEmitter<void>();
  @Output() unlinked = new EventEmitter<void>();

  readonly SaveState = SaveState;
  unlinkState = SaveState.Neutral;
  error: string | null = null;

  constructor(
    private readonly listingsService: ListingsService,
    private readonly confirm: ConfirmService,
    readonly store: ListingsStore,
  ) {}

  get mode(): CardMode {
    return this.listing.removedAt ? 'removed' : this.listing.status;
  }

  private get shown(): Listing {
    return this.store.all.find((l) => l.groupId === this.listing.groupId) ?? this.listing;
  }

  async judge(status: ListingStatus): Promise<void> {
    this.close.emit();
    await this.store.judge(this.shown, status);
  }

  async update(patch: ListingPatch): Promise<void> {
    await this.store.update(this.shown, patch);
    this.listing = this.shown.groupHistory?.find((m) => m.id === this.listing.id) ?? this.listing;
  }

  merge(): void {
    this.close.emit();
    this.store.openMerge(this.shown);
  }

  async unlink(): Promise<void> {
    if (!(await this.confirm.confirm('Dissocier cette annonce ?', 'Elle redeviendra une annonce indépendante.', 'danger', 'Dissocier'))) return;
    this.unlinkState = SaveState.Loading;
    this.error = null;
    try {
      await this.listingsService.unmerge(this.listing.id);
      this.unlinked.emit();
    } catch (error) {
      this.error = 'Impossible de dissocier cette annonce.';
      this.unlinkState = SaveState.Error;
      setTimeout(() => (this.unlinkState = SaveState.Neutral), 2000);
    }
  }
}
