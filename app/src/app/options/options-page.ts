import { Component } from '@angular/core';
import { ContactProfileForm } from '../shared/contact-profile-form/contact-profile-form';
import { PageHeader } from '../shared/page-header/page-header';
import { ChecklistService } from '../shared/services/checklist.service';
import { QuestionsService } from '../shared/services/questions.service';
import { TemplateSettings, TemplateTexts } from './templates/template-settings';
import { CostsSettings } from './costs/costs-settings';
import { DestinationsSettings } from './destinations/destinations-settings';

type OptionsTab = 'trajets' | 'checklist' | 'couts' | 'contact' | 'questions';

@Component({
  selector: 'app-options-page',
  imports: [PageHeader, ContactProfileForm, CostsSettings, DestinationsSettings, TemplateSettings],
  templateUrl: './options-page.html',
  host: { class: 'flex h-full flex-col' },
})
export class OptionsPage {
  readonly tabs: { id: OptionsTab; label: string }[] = [
    { id: 'trajets', label: 'Trajets' },
    { id: 'checklist', label: 'Checklist' },
    { id: 'couts', label: 'Coût réel' },
    { id: 'contact', label: 'Contact' },
    { id: 'questions', label: 'Questions' },
  ];
  selectedTab: OptionsTab = 'trajets';
  readonly checklistTexts: TemplateTexts = {
    title: 'Checklist',
    item: 'Point',
    add: 'Ajouter un point',
    create: 'Nouveau point',
    edit: 'Modifier le point',
    removeTitle: 'Supprimer ce point ?',
    removeText: 'Il disparaîtra de la checklist de toutes les visites.',
  };
  readonly questionTexts: TemplateTexts = {
    title: 'Questions',
    item: 'Question',
    add: 'Ajouter une question',
    create: 'Nouvelle question',
    edit: 'Modifier la question',
    removeTitle: 'Supprimer cette question ?',
    removeText: 'Elle ne sera plus proposée dans les messages aux agences.',
    conditions: true,
  };

  constructor(
    readonly checklistService: ChecklistService,
    readonly questionsService: QuestionsService,
  ) { }
}
