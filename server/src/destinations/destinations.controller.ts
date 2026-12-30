import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { SyncService } from '../sync/sync.service';
import type { DestinationInput } from './destination.type';
import { DestinationsService } from './destinations.service';

@Controller('destinations')
export class DestinationsController {
  constructor(
    private readonly destinationsService: DestinationsService,
    private readonly syncService: SyncService,
  ) { }

  @Get()
  list() {
    return this.destinationsService.destinations();
  }

  @Get('search')
  search(@Query('q') query: string) {
    return this.destinationsService.searchAddresses(query);
  }

  @Get(':id/journey')
  journey(@Param('id') id: string, @Query('lat') lat: string, @Query('lon') lon: string) {
    return this.destinationsService.journey(id, Number(lat), Number(lon));
  }

  @Post()
  add(@Body() body: DestinationInput) {
    return this.destinationsService.addDestination(body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: DestinationInput) {
    return this.destinationsService.updateDestination(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.destinationsService.removeDestination(id);
    await this.syncService.refreshCommutes();
  }
}
