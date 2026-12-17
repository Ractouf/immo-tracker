import { Component, EventEmitter, Output } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Modal } from '../shared/modal/modal';
import { CostSettings } from '../shared/models/listing.model';
import { CostsService } from '../shared/services/costs.service';

type Field = { key: keyof CostSettings; label: string; unit: string; step: number };

/** The prices and habits behind each listing's true monthly cost. */
@Component({
  selector: 'app-costs-modal',
  imports: [FormsModule, Modal],
  templateUrl: './costs-modal.html',
})
export class CostsModal {
  /** Totals changed: listings need reloading. */
  @Output() changed = new EventEmitter<void>();

  readonly fields: Field[] = [
    { key: 'gasPricePerKwh', label: 'Prix du gaz', unit: '€/kWh', step: 0.01 },
    { key: 'electricityPricePerKwh', label: 'Prix de l’électricité', unit: '€/kWh', step: 0.01 },
    { key: 'electricityPerMonth', label: 'Électricité hors chauffage', unit: '€/mois', step: 5 },
    { key: 'waterPerMonth', label: 'Eau', unit: '€/mois', step: 5 },
    { key: 'internetPerMonth', label: 'Internet', unit: '€/mois', step: 5 },
    { key: 'chargesWhenUnknown', label: 'Charges si l’annonce ne les donne pas', unit: '€/mois', step: 5 },
    { key: 'usageFactor', label: 'Part de la consommation PEB réellement utilisée', unit: '(0,8 = 80 %)', step: 0.05 },
    { key: 'surfaceWhenUnknown', label: 'Surface si inconnue', unit: 'm²', step: 5 },
  ];

  modalOpen = false;
  settings: CostSettings | null = null;
  defaults: CostSettings | null = null;
  busy = false;
  error: string | null = null;

  constructor(private readonly costsService: CostsService) { }

  async openModal(): Promise<void> {
    this.modalOpen = true;
    this.error = null;
    const { settings, defaults } = await this.costsService.get();
    this.settings = { ...settings };
    this.defaults = defaults;
  }

  closeModal(): void {
    this.modalOpen = false;
  }

  reset(): void {
    if (this.defaults) this.settings = { ...this.defaults };
  }

  async save(form: NgForm): Promise<void> {
    if (!this.settings || form.invalid || this.busy) return;
    this.busy = true;
    this.error = null;
    try {
      await this.costsService.save(this.settings);
      this.changed.emit();
      this.modalOpen = false;
    } catch {
      this.error = 'Échec, réessaie.';
    } finally {
      this.busy = false;
    }
  }
}
