import { Injectable } from '@nestjs/common';
import { join } from 'path';
import { TemplateStore } from '../common/services/template-store.service';
import { QUESTION_CONDITIONS } from '../common/shared/listing-fields.helper';
import type { ChecklistTemplateItem } from '../listings/listing.type';

const FILE = join(__dirname, '..', '..', 'data', 'questions.json');

export const DEFAULT_QUESTIONS: ChecklistTemplateItem[] = [
  { id: 'address', label: 'Quelle est l’adresse exacte du bien ?', transaction: 'all', kind: 'all', missing: 'address' },
  { id: 'charges', label: 'À combien s’élèvent les charges mensuelles et que comprennent-elles ?', transaction: 'for-rent', kind: 'all', missing: 'monthlyCharges' },
  { id: 'laundry', label: 'Y a-t-il un emplacement avec raccordement pour une machine à laver ?', transaction: 'for-rent', kind: 'all', missing: 'hasLaundry' },
  { id: 'surface', label: 'Quelle est la surface habitable ?', transaction: 'all', kind: 'all', missing: 'netHabitableSurface' },
  { id: 'peb', label: 'Quel est le PEB du bien ?', transaction: 'all', kind: 'all', missing: 'peb' },
  { id: 'heating', label: 'Quel est le type de chauffage ?', transaction: 'all', kind: 'all', missing: 'heatingType' },
  { id: 'floor', label: 'À quel étage se trouve le bien, et y a-t-il un ascenseur ?', transaction: 'all', kind: 'apartment', missing: 'floor' },
  { id: 'availability', label: 'À partir de quelle date le bien est-il disponible ?', transaction: 'for-rent', kind: 'all', missing: 'availabilityDate' },
  { id: 'deposit', label: 'Quel est le montant de la garantie locative ?', transaction: 'for-rent', kind: 'all' },
  { id: 'domicile', label: 'La domiciliation est-elle possible ?', transaction: 'for-rent', kind: 'all' },
  { id: 'documents', label: 'Quels documents souhaitez-vous pour le dossier ?', transaction: 'for-rent', kind: 'all' },
  { id: 'coownership', label: 'Quel est le montant des charges de copropriété, et des travaux sont-ils prévus ?', transaction: 'for-sale', kind: 'apartment' },
  { id: 'compliance', label: 'Le bien est-il conforme sur le plan urbanistique et électrique ?', transaction: 'for-sale', kind: 'all' },
];

@Injectable()
export class QuestionsService extends TemplateStore {
  constructor() {
    super(FILE, DEFAULT_QUESTIONS, Object.keys(QUESTION_CONDITIONS));
  }
}
