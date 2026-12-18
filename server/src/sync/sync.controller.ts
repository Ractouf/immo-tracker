import { Body, Controller, Get, Post } from '@nestjs/common';
import { parseSearches } from '../listings/search.model';
import { Sources } from '../sources/sources';
import { SyncService } from './sync.service';

@Controller()
export class SyncController {
  constructor(
    private readonly syncService: SyncService,
    private readonly sources: Sources,
  ) { }

  @Get('sources')
  list() {
    return this.sources.list();
  }

  @Post('listings/sync')
  sync(@Body() body: unknown) {
    return this.syncService.sync(parseSearches(body));
  }

  @Post('listings/enrich')
  enrich() {
    return this.syncService.enrichAll();
  }
}
