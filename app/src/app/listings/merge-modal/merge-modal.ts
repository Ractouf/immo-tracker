import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Badge } from '../../shared/badge/badge';
import { ListingSpecs } from '../../shared/listing-specs/listing-specs';
import { UNKNOWN_AGENCY } from '../../shared/constants/agencies';
import { Modal } from '../../shared/modal/modal';
import { Listing } from '../../shared/models/listing.model';
import { PricePipe } from '../../shared/pipes/price.pipe';
import { ListingsService } from '../../shared/services/listings.service';
import { MergeSuggestion, isOtherProperty, isPossibleMatch, suggestMatches } from '../../shared/utils/merge-match';

@Component({
  selector: 'app-merge-modal',
  imports: [FormsModule, DatePipe, NgTemplateOutlet, PricePipe, Badge, Modal, ListingSpecs],
  templateUrl: './merge-modal.html',
})
export class MergeModal {
  @Input({ required: true }) source!: Listing;
  @Input({ required: true }) listings!: Listing[];
  @Output() close = new EventEmitter<void>();
  @Output() merged = new EventEmitter<void>();
  @Output() preview = new EventEmitter<Listing>();

  readonly unknownAgency = UNKNOWN_AGENCY;

  query = '';
  suggestions: MergeSuggestion[] = [];
  merging = false;
  error: string | null = null;

  constructor(private readonly listingsService: ListingsService) {}

  ngOnInit(): void {
    this.suggestions = suggestMatches(this.source, this.listings.filter((l) => isOtherProperty(this.source, l)));
  }

  async merge(candidate: Listing): Promise<void> {
    this.merging = true;
    this.error = null;
    try {
      await this.listingsService.merge(this.source.immowebId, candidate.immowebId);
      this.merged.emit();
    } catch (error) {
      this.error = 'Impossible de fusionner ces annonces.';
    } finally {
      this.merging = false;
    }
  }

  get candidates(): Listing[] {
    const seen = new Set<number>();
    const query = this.query.trim().toLowerCase();
    const suggested = new Set(this.suggestions.map((s) => s.listing.immowebId));
    return this.listings.filter((l) => {
      if (!isOtherProperty(this.source, l) || suggested.has(l.immowebId)) return false;
      if (!isPossibleMatch(this.source, l)) return false;
      if (seen.has(l.immowebId)) return false;
      seen.add(l.immowebId);
      if (!query) return true;
      return [l, ...(l.groupHistory ?? [])].some(
        (m) =>
          query.includes(String(m.immowebId)) ||
          [m.street, m.title, m.locality, m.postalCode, m.agencyName].some((field) => (field ?? '').toLowerCase().includes(query)),
      );
    });
  }
}
