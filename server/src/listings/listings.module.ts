import { Module, forwardRef } from '@nestjs/common';
import { ChecklistModule } from '../checklist/checklist.module';
import { CostsModule } from '../costs/costs.module';
import { DestinationsModule } from '../destinations/destinations.module';
import { ShopsModule } from '../shops/shops.module';
import { SourcesModule } from '../sources/sources.module';
import { TransitModule } from '../transit/transit.module';
import { ListingsStoreService } from './listings-store.service';
import { ListingsController } from './listings.controller';
import { ListingsService } from './listings.service';

@Module({
  imports: [
    ChecklistModule,
    CostsModule,
    SourcesModule,
    TransitModule,
    ShopsModule,
    forwardRef(() => DestinationsModule),
  ],
  providers: [
    ListingsService,
    ListingsStoreService,
  ],
  controllers: [
    ListingsController,
  ],
  exports: [
    ListingsStoreService,
  ],
})
export class ListingsModule { }
