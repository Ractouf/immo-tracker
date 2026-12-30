import { Module } from '@nestjs/common';
import { ChecklistController } from '../checklist/checklist.controller';
import { ChecklistService } from '../checklist/checklist.service';
import { ConfigController } from '../config/config.controller';
import { CostsService } from '../costs/costs.service';
import { CostsController } from '../costs/costs.controller';
import { DestinationsService } from '../destinations/destinations.service';
import { DestinationsController } from '../destinations/destinations.controller';
import type { SourceAdapter } from '../sources/source.type';
import { SOURCES, SourcesService } from '../sources/sources.service';
import { BidditService } from '../sync/biddit.service';
import { SyncController } from '../sync/sync.controller';
import { SyncService } from '../sync/sync.service';
import { SearchesController } from '../searches/searches.controller';
import { SearchesService } from '../searches/searches.service';
import { ShopsService } from '../shops/shops.service';
import { TransitService } from '../transit/transit.service';
import { ListingsController } from './listings.controller';
import { ListingsService } from './listings.service';
import { ListingsStoreService } from './listings-store.service';

@Module({
  controllers: [ListingsController, SyncController, DestinationsController, CostsController, ChecklistController, ConfigController, SearchesController],
  providers: [
    ListingsService,
    ListingsStoreService,
    SyncService,
    BidditService,
    CostsService,
    ChecklistService,
    SearchesService,
    TransitService,
    ShopsService,
    DestinationsService,
    ...SOURCES,
    { provide: SourcesService, useFactory: (...adapters: SourceAdapter[]) => new SourcesService(adapters), inject: [...SOURCES] },
  ],
})
export class ListingsModule { }
