import { Component } from '@angular/core';
import { ContactProfileForm } from '../shared/contact-profile-form/contact-profile-form';
import { PageHeader } from '../shared/page-header/page-header';
import { ChecklistSettings } from './checklist/checklist-settings';
import { CostsSettings } from './costs/costs-settings';
import { DestinationsSettings } from './destinations/destinations-settings';

type OptionsTab = 'trajets' | 'checklist' | 'couts' | 'contact';

@Component({
  selector: 'app-options-page',
  imports: [PageHeader, ChecklistSettings, ContactProfileForm, CostsSettings, DestinationsSettings],
  templateUrl: './options-page.html',
  host: { class: 'flex h-full flex-col' },
})
export class OptionsPage {
  readonly tabs: { id: OptionsTab; label: string }[] = [
    { id: 'trajets', label: 'Trajets' },
    { id: 'checklist', label: 'Checklist' },
    { id: 'couts', label: 'Coût réel' },
    { id: 'contact', label: 'Contact' },
  ];
  selectedTab: OptionsTab = 'trajets';
}
