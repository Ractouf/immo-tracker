import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { join } from 'path';
import type { ChecklistTemplateItem } from '../listings/listing.type';

const FILE = join(__dirname, '..', '..', 'data', 'checklist.json');

export const DEFAULT_CHECKLIST: ChecklistTemplateItem[] = [
  { id: 'entry', label: 'Date d’entrée et durée du bail', transaction: 'for-rent', kind: 'all' },
  { id: 'deposit', label: 'Garantie locative : montant et forme (compte bloqué, banque)', transaction: 'for-rent', kind: 'all' },
  { id: 'domicile', label: 'Domiciliation possible', transaction: 'for-rent', kind: 'all' },
  { id: 'charges', label: 'Charges : ce qu’elles couvrent, dernier décompte annuel', transaction: 'for-rent', kind: 'all' },
  { id: 'upkeep', label: 'Entretien du jardin et de la chaudière : à charge de qui', transaction: 'for-rent', kind: 'house' },
  { id: 'availability', label: 'Date de disponibilité et délai de signature', transaction: 'for-sale', kind: 'all' },
  { id: 'planning', label: 'Urbanisme : permis, conformité, renseignements urbanistiques', transaction: 'for-sale', kind: 'all' },
  { id: 'electricity', label: 'Électricité : conformité et date du contrôle', transaction: 'for-sale', kind: 'all' },
  { id: 'windows', label: 'Châssis et vitrage : âge, double vitrage', transaction: 'for-sale', kind: 'all' },
  { id: 'roof', label: 'Toiture : âge, état, isolation', transaction: 'for-sale', kind: 'house' },
  { id: 'structure', label: 'Fissures, fondations, cave sèche', transaction: 'for-sale', kind: 'house' },
  { id: 'sewer', label: 'Égouttage et citerne à mazout', transaction: 'for-sale', kind: 'house' },
  { id: 'coownership', label: 'Copropriété : charges, fonds de réserve, travaux votés (PV d’AG)', transaction: 'for-sale', kind: 'apartment' },
  { id: 'common', label: 'Communs, ascenseur, cave et parking', transaction: 'all', kind: 'apartment' },
  { id: 'garden', label: 'Jardin : orientation, mitoyenneté, vis-à-vis', transaction: 'all', kind: 'house' },
  { id: 'laundry', label: 'Emplacement et raccordement machine à laver', transaction: 'all', kind: 'all' },
  { id: 'damp', label: 'Humidité, moisissures, odeurs (coins, salle de bain)', transaction: 'all', kind: 'all' },
  { id: 'water', label: 'Pression et eau chaude (ouvrir un robinet)', transaction: 'all', kind: 'all' },
  { id: 'noise', label: 'Bruit : rue, voisins, châssis', transaction: 'all', kind: 'all' },
  { id: 'heating', label: 'Chauffage : type, âge de la chaudière, thermostat', transaction: 'all', kind: 'all' },
  { id: 'network', label: 'Réseau mobile et internet', transaction: 'all', kind: 'all' },
  { id: 'peb', label: 'Certificat PEB : classe et consommation', transaction: 'all', kind: 'all' },
  { id: 'surface', label: 'Surface réelle et plan', transaction: 'all', kind: 'all' },
];

const TRANSACTIONS = new Set(['all', 'for-sale', 'for-rent']);
const KINDS = new Set(['all', 'house', 'apartment']);

@Injectable()
export class ChecklistService {
  async list(): Promise<ChecklistTemplateItem[]> {
    try {
      return JSON.parse(await fs.readFile(FILE, 'utf-8')) as ChecklistTemplateItem[];
    } catch (error: any) {
      if (error.code === 'ENOENT') return DEFAULT_CHECKLIST;
      throw error;
    }
  }

  async add(value: unknown): Promise<ChecklistTemplateItem> {
    const item = { ...parse(value), id: randomUUID() };
    await this.save([...(await this.list()), item]);
    return item;
  }

  async update(id: string, value: unknown): Promise<ChecklistTemplateItem> {
    const all = await this.list();
    if (!all.some((i) => i.id === id)) throw new NotFoundException(`Point ${id} introuvable`);
    const item = { ...parse(value), id };
    await this.save(all.map((i) => (i.id === id ? item : i)));
    return item;
  }

  async remove(id: string): Promise<void> {
    await this.save((await this.list()).filter((i) => i.id !== id));
  }

  private async save(items: ChecklistTemplateItem[]): Promise<void> {
    await fs.mkdir(join(FILE, '..'), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(items, null, 2), 'utf-8');
  }
}

function parse(value: any): Omit<ChecklistTemplateItem, 'id'> {
  const label = typeof value?.label === 'string' ? value.label.trim() : '';
  if (!label) throw new BadRequestException('label is required');
  return {
    label,
    transaction: TRANSACTIONS.has(value?.transaction) ? value.transaction : 'all',
    kind: KINDS.has(value?.kind) ? value.kind : 'all',
  };
}
