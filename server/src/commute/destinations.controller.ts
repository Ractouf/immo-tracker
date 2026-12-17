import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ListingsService } from '../listings/listings.service';
import { CommuteService } from './commute.service';

/** Changing destinations recomputes every listing's commutes before answering (a few seconds). */
@Controller('destinations')
export class DestinationsController {
  constructor(
    private readonly commute: CommuteService,
    private readonly listings: ListingsService,
  ) { }

  @Get()
  list() {
    return this.commute.destinations();
  }

  @Post()
  async add(@Body() body: { label: string; address: string }) {
    const destination = await this.commute.addDestination(body.label, body.address);
    await this.listings.refreshCommutes();
    return destination;
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.commute.removeDestination(id);
    await this.listings.refreshCommutes();
  }
}
