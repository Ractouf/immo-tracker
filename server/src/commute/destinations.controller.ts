import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { SyncService } from '../sync/sync.service';
import type { DestinationInput } from './commute.model';
import { CommuteService } from './commute.service';

@Controller('destinations')
export class DestinationsController {
  constructor(
    private readonly commute: CommuteService,
    private readonly sync: SyncService,
  ) { }

  @Get()
  list() {
    return this.commute.destinations();
  }

  @Get('search')
  search(@Query('q') query: string) {
    return this.commute.searchAddresses(query);
  }

  @Get(':id/journey')
  journey(@Param('id') id: string, @Query('lat') lat: string, @Query('lon') lon: string) {
    return this.commute.journey(id, Number(lat), Number(lon));
  }

  @Post()
  add(@Body() body: DestinationInput) {
    return this.commute.addDestination(body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: DestinationInput) {
    return this.commute.updateDestination(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.commute.removeDestination(id);
    await this.sync.refreshCommutes();
  }
}
