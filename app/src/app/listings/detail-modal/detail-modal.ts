import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SaveState } from '../../shared/enums/save-state.enum';
import { Listing } from '../../shared/models/listing.model';
import { ListingsService } from '../../shared/services/listings.service';
import { Card } from '../card/card';

@Component({
  selector: 'app-detail-modal',
  imports: [Card],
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

  constructor(private readonly listingsService: ListingsService) {}

  confirmingUnlink = false;

  async unlink(): Promise<void> {
    this.confirmingUnlink = false;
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
