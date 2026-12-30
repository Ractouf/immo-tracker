import { BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { dirname } from 'path';
import type { ChecklistTemplateItem } from '../../listings/listing.type';

const TRANSACTIONS = new Set(['all', 'for-sale', 'for-rent']);
const KINDS = new Set(['all', 'house', 'apartment']);

export abstract class TemplateStore {
  protected constructor(
    private readonly file: string,
    private readonly defaults: ChecklistTemplateItem[],
    private readonly conditions: string[] = [],
  ) { }

  async list(): Promise<ChecklistTemplateItem[]> {
    try {
      return JSON.parse(await fs.readFile(this.file, 'utf-8')) as ChecklistTemplateItem[];
    } catch (error: any) {
      if (error.code === 'ENOENT') return this.defaults;
      throw error;
    }
  }

  async add(value: unknown): Promise<ChecklistTemplateItem> {
    const item = { ...this.parse(value), id: randomUUID() };
    await this.save([...(await this.list()), item]);
    return item;
  }

  async update(id: string, value: unknown): Promise<ChecklistTemplateItem> {
    const all = await this.list();
    if (!all.some((i) => i.id === id)) throw new NotFoundException(`${id} introuvable`);
    const item = { ...this.parse(value), id };
    await this.save(all.map((i) => (i.id === id ? item : i)));
    return item;
  }

  async remove(id: string): Promise<void> {
    await this.save((await this.list()).filter((i) => i.id !== id));
  }

  private parse(value: any): Omit<ChecklistTemplateItem, 'id'> {
    const label = typeof value?.label === 'string' ? value.label.trim() : '';
    if (!label) throw new BadRequestException('label is required');
    return {
      label,
      transaction: TRANSACTIONS.has(value?.transaction) ? value.transaction : 'all',
      kind: KINDS.has(value?.kind) ? value.kind : 'all',
      ...(this.conditions.includes(value?.missing) && { missing: value.missing }),
    };
  }

  private async save(items: ChecklistTemplateItem[]): Promise<void> {
    await fs.mkdir(dirname(this.file), { recursive: true });
    await fs.writeFile(this.file, JSON.stringify(items, null, 2), 'utf-8');
  }
}
