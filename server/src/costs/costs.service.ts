import { Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import { join } from 'path';
import type { CostSettings } from '../listings/listing.type';
import { parseCostSettings } from '../listings/helpers/true-cost.helper';

const FILE = join(__dirname, '..', '..', 'data', 'cost-settings.json');

@Injectable()
export class CostsService {
  async get(): Promise<CostSettings> {
    try {
      return parseCostSettings(JSON.parse(await fs.readFile(FILE, 'utf-8')));
    } catch (error: any) {
      if (error.code === 'ENOENT') return parseCostSettings(null);
      throw error;
    }
  }

  async save(value: unknown): Promise<CostSettings> {
    const settings = parseCostSettings(value);
    await fs.mkdir(join(FILE, '..'), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(settings, null, 2), 'utf-8');
    return settings;
  }
}
