import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { SyncService } from '../sync/sync.service';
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

  @Post()
  async add(@Body() body: { label: string; address: string }) {
    const destination = await this.commute.addDestination(body.label, body.address);
    await this.sync.refreshCommutes();
    return destination;
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.commute.removeDestination(id);
    await this.sync.refreshCommutes();
  }
}
