import { Module, forwardRef } from '@nestjs/common';
import { DestinationsModule } from '../destinations/destinations.module';
import { ListingsModule } from '../listings/listings.module';
import { SearchesModule } from '../searches/searches.module';
import { ShopsModule } from '../shops/shops.module';
import { SourcesModule } from '../sources/sources.module';
import { TransitModule } from '../transit/transit.module';
import { BidditService } from './biddit.service';
import { SyncController } from './sync.controller';
import { SyncService } from './sync.service';

@Module({
  imports: [
    forwardRef(() => ListingsModule),
    forwardRef(() => DestinationsModule),
    SearchesModule,
    SourcesModule,
    TransitModule,
    ShopsModule,
  ],
  providers: [
    SyncService,
    BidditService,
  ],
  controllers: [
    SyncController,
  ],
  exports: [
    SyncService,
  ],
})
export class SyncModule { }
