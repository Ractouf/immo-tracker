import { Module } from '@nestjs/common';
import { ConfigController } from '../config.controller';
import { CostSettingsStore } from '../costs/cost-settings.store';
import { CostsController } from '../costs/costs.controller';
import { CommuteService } from '../commute/commute.service';
import { DestinationsController } from '../commute/destinations.controller';
import { ImmovlanSource } from '../sources/immovlan.source';
import { ImmowebSource } from '../sources/immoweb.source';
import { SOURCE_ADAPTERS, SourceAdapter } from '../sources/source';
import { TransitService } from '../transit/transit.service';
import { BidditService } from './biddit.service';
import { ListingsController } from './listings.controller';
import { ListingsService } from './listings.service';
import { AdsStore } from './ads.store';
import { ListingsStore } from './listings.store';
import { MergeDecisionsStore } from './merge-decisions.store';

@Module({
  controllers: [ListingsController, DestinationsController, CostsController, ConfigController],
  providers: [
    ListingsService,
    ListingsStore,
    AdsStore,
    MergeDecisionsStore,
    BidditService,
    CostSettingsStore,
    TransitService,
    CommuteService,
    ImmowebSource,
    ImmovlanSource,
    // Every site searched at sync: add a SourceAdapter here to support another one.
    { provide: SOURCE_ADAPTERS, useFactory: (...adapters: SourceAdapter[]) => adapters, inject: [ImmowebSource, ImmovlanSource] },
  ],
})
export class ListingsModule { }
