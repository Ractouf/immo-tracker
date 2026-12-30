import { Module, forwardRef } from '@nestjs/common';
import { SyncModule } from '../sync/sync.module';
import { TransitModule } from '../transit/transit.module';
import { DestinationsController } from './destinations.controller';
import { DestinationsService } from './destinations.service';

@Module({
  imports: [
    TransitModule,
    forwardRef(() => SyncModule),
  ],
  providers: [
    DestinationsService,
  ],
  controllers: [
    DestinationsController,
  ],
  exports: [
    DestinationsService,
  ],
})
export class DestinationsModule { }
