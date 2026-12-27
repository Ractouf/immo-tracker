import { Module } from '@nestjs/common';
import { ChecklistController } from '../checklist/checklist.controller';
import { ChecklistStore } from '../checklist/checklist.store';
import { ConfigController } from '../config.controller';
import { ContactProfileStore } from '../contact/contact-profile.store';
import { ContactController } from '../contact/contact.controller';
import { CostSettingsStore } from '../costs/cost-settings.store';
import { CostsController } from '../costs/costs.controller';
import { CommuteService } from '../commute/commute.service';
import { DestinationsController } from '../commute/destinations.controller';
import type { SourceAdapter } from '../sources/source';
import { SOURCES, Sources } from '../sources/sources';
import { BidditService } from '../sync/biddit.service';
import { SyncController } from '../sync/sync.controller';
import { SyncService } from '../sync/sync.service';
import { ShopsService } from '../shops/shops.service';
import { TransitService } from '../transit/transit.service';
import { ListingsController } from './listings.controller';
import { ListingsService } from './listings.service';
import { ListingsStore } from './listings.store';

@Module({
  controllers: [ListingsController, SyncController, DestinationsController, CostsController, ChecklistController, ContactController, ConfigController],
  providers: [
    ListingsService,
    ListingsStore,
    SyncService,
    BidditService,
    CostSettingsStore,
    ChecklistStore,
    ContactProfileStore,
    TransitService,
    ShopsService,
    CommuteService,
    ...SOURCES,
    { provide: Sources, useFactory: (...adapters: SourceAdapter[]) => new Sources(adapters), inject: [...SOURCES] },
  ],
})
export class ListingsModule { }
