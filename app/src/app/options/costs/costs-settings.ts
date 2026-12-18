import { Component, OnInit } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { SaveState } from '../../shared/enums/save-state.enum';
import { CostSettings } from '../../shared/models/listing.model';
import { CostsService } from './costs.service';

type Field = { key: keyof CostSettings; label: string; unit: string; step: number };

@Component({
  selector: 'app-costs-settings',
  imports: [FormsModule],
  templateUrl: './costs-settings.html',
})
export class CostsSettings implements OnInit {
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

  readonly SaveState = SaveState;
  settings: CostSettings | null = null;
  defaults: CostSettings | null = null;
  saveState = SaveState.Neutral;
  error: string | null = null;

  constructor(private readonly costsService: CostsService) { }

  async ngOnInit(): Promise<void> {
    const { settings, defaults } = await this.costsService.get();
    this.settings = { ...settings };
    this.defaults = defaults;
  }

  reset(): void {
    if (this.defaults) this.settings = { ...this.defaults };
  }

  async save(form: NgForm): Promise<void> {
    if (!this.settings || form.invalid || this.saveState === SaveState.Loading) return;
    this.saveState = SaveState.Loading;
    this.error = null;
    try {
      await this.costsService.save(this.settings);
      this.saveState = SaveState.Ok;
    } catch {
      this.saveState = SaveState.Error;
      this.error = 'Échec, réessaie.';
    }
    setTimeout(() => (this.saveState = SaveState.Neutral), 1500);
  }
}
