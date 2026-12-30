import { BadRequestException, Controller, Get, Post } from '@nestjs/common';
import { SearchesStore } from '../searches/searches.store';
import { Sources } from '../sources/sources';
import { SyncService } from './sync.service';

@Controller()
export class SyncController {
  constructor(
    private readonly syncService: SyncService,
    private readonly sources: Sources,
    private readonly searches: SearchesStore,
  ) { }

  @Get('sources')
  list() {
    return this.sources.list();
  }

  @Post('listings/sync')
  async sync() {
    const active = (await this.searches.list()).filter((s) => s.active);
    if (!active.length) throw new BadRequestException('Aucune recherche active');
    return this.syncService.sync(active);
  }

  @Post('listings/enrich')
  enrich() {
    return this.syncService.enrichAll();
  }
}
