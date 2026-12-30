import { Component } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ConfirmService } from '../../../../shared/confirm/confirm.service';
import { BRUSSELS_MUNICIPALITIES, municipalityLabel } from '../../../../shared/constants/municipalities';
import { ThousandSeparatorDirective } from '../../../../shared/directives/thousand-separator.directive';
import { Dropdown } from '../../../../shared/dropdown/dropdown';
import { EmptyState } from '../../../../shared/empty-state/empty-state';
import { Modal } from '../../../../shared/modal/modal';
import { ListingSearch, PROPERTY_TYPE_OPTIONS, TRANSACTION_OPTIONS } from '../../../../shared/models/search.model';
import { SearchesService } from '../../../../shared/services/searches.service';
import { SourcesService } from '../../../../shared/services/sources.service';
import { Toggle } from '../../../../shared/toggle/toggle';
import { SearchRow } from '../search-row/search-row';
import { randomId } from '../../../../shared/utils/random-id';

type SearchDraft = Omit<ListingSearch, 'postalCodes' | 'sources'> & { postalCodes: string; sources: string[] };

@Component({
  selector: 'app-search-modal',
  imports: [FormsModule, Dropdown, EmptyState, Modal, SearchRow, Toggle, ThousandSeparatorDirective],
  templateUrl: './search-modal.html',
})
export class SearchModal {
  readonly propertyTypeOptions = PROPERTY_TYPE_OPTIONS;
  readonly transactionOptions = TRANSACTION_OPTIONS;
  readonly quickPostalCodes = Object.entries(BRUSSELS_MUNICIPALITIES).map(([code]) => ({ code, label: municipalityLabel(code) }));

  modalOpen = false;
  draft: SearchDraft | null = null;
  private draftFromList = false;

  constructor(
    readonly searchesService: SearchesService,
    readonly sourcesService: SourcesService,
    private readonly confirm: ConfirmService,
  ) { }

  openModal(): void {
    this.modalOpen = true;
    this.draft = null;
  }

  closeModal(): void {
    this.modalOpen = false;
    this.draft = null;
  }

  newSearch(): void {
    this.draftFromList = this.modalOpen;
    this.modalOpen = true;
    this.draft = {
      id: randomId(),
      name: '',
      active: true,
      sources: this.sourcesService.ids,
      transaction: 'for-rent',
      propertyType: 'apartment',
      postalCodes: '',
      minPrice: null,
      maxPrice: null,
      minBedroomCount: null,
    };
  }

  edit(search: ListingSearch): void {
    this.draftFromList = this.modalOpen;
    this.modalOpen = true;
    this.draft = { ...search, postalCodes: search.postalCodes.join(', '), sources: search.sources ?? this.sourcesService.ids };
  }

  get priceRangeInvalid(): boolean {
    const { minPrice, maxPrice } = this.draft ?? {};
    return minPrice != null && maxPrice != null && minPrice > maxPrice;
  }

  saveDraft(form: NgForm): void {
    if (!this.draft || form.invalid || this.priceRangeInvalid || this.draft.sources.length === 0) return;
    const postalCodes = this.parsePostalCodes(this.draft.postalCodes);
    this.searchesService.save({ ...this.draft, name: this.draft.name.trim(), postalCodes });
    this.cancelEdit();
  }

  cancelEdit(): void {
    if (this.draftFromList) this.draft = null;
    else this.closeModal();
  }

  async remove(search: ListingSearch): Promise<void> {
    const confirmed = await this.confirm.confirm(`Supprimer la recherche « ${search.name} » ?`, 'Les annonces trouvées uniquement par cette recherche ne seront plus affichées. Cette action est irréversible.', 'danger', 'Supprimer');
    if (confirmed) this.searchesService.remove(search.id);
  }

  togglePostalCode(code: string): void {
    if (!this.draft) return;
    const codes = this.parsePostalCodes(this.draft.postalCodes);
    const next = codes.includes(code) ? codes.filter((c) => c !== code) : [...codes, code].sort();
    this.draft.postalCodes = next.join(', ');
  }

  hasPostalCode(code: string): boolean {
    return !!this.draft && this.parsePostalCodes(this.draft.postalCodes).includes(code);
  }

  private parsePostalCodes(raw: string): string[] {
    return [...new Set(raw.split(/[\s,;]+/).map((c) => c.trim()).filter(Boolean))];
  }
}
