import { NgTemplateOutlet } from '@angular/common';
import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { HEATING_LABELS } from '../../constants/listing-details';
import { SaveState } from '../../enums/save-state.enum';
import { Modal } from '../../modal/modal';
import { Listing, ListingAnswers } from '../../models/listing.model';
import { PEB_ORDER } from '@common/listing-sort.helper';
import { ListingsService } from '../../services/listings.service';
import { ListingsStore } from '../../services/listings-store.service';

type BooleanKey = 'waterIncluded' | 'heatingIncluded' | 'electricityIncluded' | 'internetIncluded' | 'hasLift' | 'hasLaundry';
type Draft = { [K in keyof ListingAnswers]-?: ListingAnswers[K] | null };

const EMPTY: Draft = {
  monthlyCharges: null,
  waterIncluded: null,
  heatingIncluded: null,
  electricityIncluded: null,
  internetIncluded: null,
  netHabitableSurface: null,
  peb: null,
  heatingType: null,
  floor: null,
  hasLift: null,
  availabilityDate: null,
  hasLaundry: null,
};

@Component({
  selector: 'app-answers-modal',
  imports: [FormsModule, Modal, NgTemplateOutlet],
  templateUrl: './answers-modal.html',
})
export class AnswersModal implements OnInit {
  @Input({ required: true }) listing!: Listing;
  @Output() close = new EventEmitter<void>();

  readonly SaveState = SaveState;
  readonly pebs = PEB_ORDER;
  readonly heatings = Object.entries(HEATING_LABELS).map(([id, label]) => ({ id, label }));
  readonly covers: { key: BooleanKey; label: string }[] = [
    { key: 'waterIncluded', label: 'Eau' },
    { key: 'heatingIncluded', label: 'Chauffage' },
    { key: 'electricityIncluded', label: 'Électricité' },
    { key: 'internetIncluded', label: 'Internet' },
  ];
  draft: Draft = { ...EMPTY };
  saveState = SaveState.Neutral;
  error: string | null = null;

  constructor(
    private readonly listingsService: ListingsService,
    private readonly store: ListingsStore,
  ) { }

  ngOnInit(): void {
    this.draft = { ...EMPTY, ...this.listing.answers };
  }

  get rent(): boolean {
    return this.listing.transaction === 'for-rent';
  }

  get count(): number {
    return Object.values(this.draft).filter((value) => value !== null && value !== '').length;
  }

  hint(key: keyof ListingAnswers): string {
    if (this.listing.answers?.[key] !== undefined) return 'Selon l’annonce';
    const value = key === 'hasLaundry' ? null : this.listing[key];
    if (value === null || value === undefined) return 'Pas dans l’annonce';
    const shown = typeof value === 'boolean' ? (value ? 'oui' : 'non') : key === 'heatingType' ? (HEATING_LABELS[value] ?? value).toLowerCase() : value;
    return `Selon l’annonce : ${shown}`;
  }

  get dateHint(): string {
    const { answers, availableImmediately, availabilityDate } = this.listing;
    if (answers?.availabilityDate) return '';
    if (availableImmediately) return 'annonce : de suite';
    return availabilityDate ? `annonce : ${availabilityDate.split('-').reverse().join('/')}` : '';
  }

  clear(): void {
    this.draft = { ...EMPTY };
  }

  async save(form: NgForm): Promise<void> {
    if (form.invalid || this.saveState === SaveState.Loading) return;
    this.saveState = SaveState.Loading;
    this.error = null;
    const answers = Object.fromEntries(Object.entries(this.draft).filter(([, value]) => value !== null && value !== '')) as ListingAnswers;
    try {
      await this.listingsService.update(this.listing.id, { answers });
      await this.store.loadAll();
      this.close.emit();
    } catch {
      this.saveState = SaveState.Neutral;
      this.error = 'L’enregistrement a échoué, réessaie.';
    }
  }
}
