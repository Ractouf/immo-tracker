import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PEB_ORDER } from '@common/listing-sort.helper';
import { HEATING_LABELS } from '../../constants/listing-details';
import { SaveState } from '../../enums/save-state.enum';
import { Dropdown } from '../../dropdown/dropdown';
import { Modal } from '../../modal/modal';
import { Listing, ListingAnswers } from '../../models/listing.model';
import { ListingsService } from '../../services/listings.service';
import { ListingsStore } from '../../services/listings-store.service';

type Key = keyof ListingAnswers;
type Value = ListingAnswers[Key] | null;

interface Field {
  key: Key;
  label: string;
  kind: 'number' | 'yesNo' | 'choice' | 'date';
  unit?: string;
  step?: string;
  choices?: { id: string; label: string }[];
  rent?: boolean;
  apartment?: boolean;
}

const YES_NO = [
  { id: 'true', label: 'Oui' },
  { id: 'false', label: 'Non' },
];

const SECTIONS: { title: string; rent?: boolean; fields: Field[] }[] = [
  {
    title: 'Charges',
    rent: true,
    fields: [
      { key: 'monthlyCharges', label: 'Montant', kind: 'number', unit: '€/mois', step: 'any' },
      { key: 'waterIncluded', label: 'Eau comprise', kind: 'yesNo' },
      { key: 'heatingIncluded', label: 'Chauffage compris', kind: 'yesNo' },
      { key: 'electricityIncluded', label: 'Électricité comprise', kind: 'yesNo' },
      { key: 'internetIncluded', label: 'Internet compris', kind: 'yesNo' },
    ],
  },
  {
    title: 'Logement',
    fields: [
      { key: 'netHabitableSurface', label: 'Surface', kind: 'number', unit: 'm²', step: 'any' },
      { key: 'peb', label: 'PEB', kind: 'choice', choices: PEB_ORDER.map((peb) => ({ id: peb, label: peb })) },
      { key: 'heatingType', label: 'Type de chauffage', kind: 'choice', choices: Object.entries(HEATING_LABELS).map(([id, label]) => ({ id, label })) },
      { key: 'floor', label: 'Étage', kind: 'number', step: '1', apartment: true },
      { key: 'hasLift', label: 'Ascenseur', kind: 'yesNo', apartment: true },
      { key: 'hasTerrace', label: 'Terrasse', kind: 'yesNo' },
      { key: 'hasGarden', label: 'Jardin', kind: 'yesNo' },
      { key: 'hasCellar', label: 'Cave', kind: 'yesNo' },
      { key: 'isFurnished', label: 'Meublé', kind: 'yesNo', rent: true },
      { key: 'hasLaundry', label: 'Place pour machine à laver', kind: 'yesNo', rent: true },
      { key: 'availabilityDate', label: 'Disponible le', kind: 'date', rent: true },
    ],
  },
];

@Component({
  selector: 'app-answers-modal',
  imports: [Dropdown, FormsModule, Modal],
  templateUrl: './answers-modal.html',
})
export class AnswersModal implements OnInit {
  @Input({ required: true }) listing!: Listing;
  @Output() close = new EventEmitter<void>();

  readonly SaveState = SaveState;
  readonly yesNo = YES_NO;
  sections: { title: string; fields: Field[] }[] = [];
  draft: Partial<Record<Key, Value>> = {};
  private initial: Partial<Record<Key, Value>> = {};
  saveState = SaveState.Neutral;
  error: string | null = null;

  constructor(
    private readonly listingsService: ListingsService,
    private readonly store: ListingsStore,
  ) { }

  ngOnInit(): void {
    const rent = this.listing.transaction === 'for-rent';
    const apartment = !!this.listing.propertyType?.startsWith('APARTMENT');
    this.sections = SECTIONS.filter((s) => rent || !s.rent)
      .map((s) => ({ title: s.title, fields: s.fields.filter((f) => (rent || !f.rent) && (apartment || !f.apartment)) }));
    for (const field of this.sections.flatMap((s) => s.fields)) this.initial[field.key] = this.current(field.key);
    this.draft = { ...this.initial };
  }

  get edited(): boolean {
    return Object.keys(this.listing.answers ?? {}).length > 0;
  }

  choice(key: Key): string | null {
    const value = this.draft[key];
    return value === null || value === undefined ? null : String(value);
  }

  setChoice(field: Field, value: string | null): void {
    this.draft[field.key] = value === null ? null : field.kind === 'yesNo' ? value === 'true' : value;
  }

  async save(): Promise<void> {
    const answers: Record<string, unknown> = { ...this.listing.answers };
    for (const [key, value] of Object.entries(this.draft) as [Key, Value][]) {
      if (value === this.initial[key]) continue;
      if (value === null || value === '') delete answers[key];
      else answers[key] = value;
    }
    await this.send(answers as ListingAnswers);
  }

  async reset(): Promise<void> {
    await this.send({});
  }

  private current(key: Key): Value {
    if (key === 'hasLaundry') return this.listing.answers?.hasLaundry ?? null;
    return (this.listing[key] as Value) ?? null;
  }

  private async send(answers: ListingAnswers): Promise<void> {
    if (this.saveState === SaveState.Loading) return;
    this.saveState = SaveState.Loading;
    this.error = null;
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
