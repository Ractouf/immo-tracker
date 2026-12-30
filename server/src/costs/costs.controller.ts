import { Body, Controller, Get, Put } from '@nestjs/common';
import { DEFAULT_COST_SETTINGS } from '../listings/helpers/true-cost.helper';
import { CostsService } from './costs.service';

@Controller('costs')
export class CostsController {
  constructor(private readonly costsService: CostsService) { }

  @Get()
  async get() {
    return { settings: await this.costsService.get(), defaults: DEFAULT_COST_SETTINGS };
  }

  @Put()
  save(@Body() body: unknown) {
    return this.costsService.save(body);
  }
}
