import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Badge } from '../../badge/badge';
import { ListingSpecs } from '../../listing-specs/listing-specs';
import { UNKNOWN_AGENCY } from '../../constants/agencies';
import { EmptyState } from '../../empty-state/empty-state';
import { Modal } from '../../modal/modal';
import { Listing } from '../../models/listing.model';
import { DATE_FORMATS } from '../../constants/date-formats';
import { CommunePipe } from '../../pipes/commune.pipe';
import { PricePipe } from '../../pipes/price.pipe';
import { ListingsService } from '../../services/listings.service';
import { SourcesService } from '../../services/sources.service';
import { MergeSuggestion, isOtherProperty, isPossibleMatch, suggestMatches } from '@merge-match';

@Component({
  selector: 'app-merge-modal',
  imports: [FormsModule, DatePipe, NgTemplateOutlet, PricePipe, CommunePipe, Badge, EmptyState, Modal, ListingSpecs],
  templateUrl: './merge-modal.html',
})
export class MergeModal {
  readonly dates = DATE_FORMATS;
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

  constructor(
    private readonly listingsService: ListingsService,
    readonly sourcesService: SourcesService,
  ) {}

  ngOnInit(): void {
    this.suggestions = suggestMatches(this.source, this.listings.filter((l) => isOtherProperty(this.source, l)));
  }

  async merge(candidate: Listing): Promise<void> {
    this.merging = true;
    this.error = null;
    try {
      await this.listingsService.merge(this.source.id, candidate.id);
      this.merged.emit();
    } catch (error) {
      this.error = 'Impossible de fusionner ces annonces.';
    } finally {
      this.merging = false;
    }
  }

  get candidates(): Listing[] {
    const seen = new Set<string>();
    const query = this.query.trim().toLowerCase();
    const suggested = new Set(this.suggestions.map((s) => s.listing.id));
    return this.listings.filter((l) => {
      if (!isOtherProperty(this.source, l) || suggested.has(l.id)) return false;
      if (!isPossibleMatch(this.source, l)) return false;
      if (seen.has(l.id)) return false;
      seen.add(l.id);
      if (!query) return true;
      return [l, ...(l.groupHistory ?? [])].some(
        (m) =>
          query.includes(m.sourceId) ||
          [m.street, m.title, m.locality, m.postalCode, m.agencyName].some((field) => (field ?? '').toLowerCase().includes(query)),
      );
    });
  }
}
