import { BadRequestException, Controller, Get, Post } from '@nestjs/common';
import { SearchesService } from '../searches/searches.service';
import { SourcesService } from '../sources/sources.service';
import { SyncService } from './sync.service';

@Controller()
export class SyncController {
  constructor(
    private readonly syncService: SyncService,
    private readonly sourcesService: SourcesService,
    private readonly searchesService: SearchesService,
  ) { }

  @Get('sources')
  list() {
    return this.sourcesService.list();
  }

  @Post('listings/sync')
  async sync() {
    const active = (await this.searchesService.list()).filter((s) => s.active);
    if (!active.length) throw new BadRequestException('Aucune recherche active');
    return this.syncService.sync(active);
  }

  @Post('listings/enrich')
  enrich() {
    return this.syncService.enrichAll();
  }
}
