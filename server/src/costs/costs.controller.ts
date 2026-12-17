import { Body, Controller, Get, Put } from '@nestjs/common';
import { DEFAULT_COST_SETTINGS } from '../listings/true-cost';
import { CostSettingsStore } from './cost-settings.store';

@Controller('costs')
export class CostsController {
  constructor(private readonly store: CostSettingsStore) { }

  @Get()
  async get() {
    return { settings: await this.store.get(), defaults: DEFAULT_COST_SETTINGS };
  }

  /** Listings are costed when read, so the next load shows the new totals. */
  @Put()
  save(@Body() body: unknown) {
    return this.store.save(body);
  }
}
