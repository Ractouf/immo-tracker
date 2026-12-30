import { Module } from '@nestjs/common';
import { ChecklistModule } from './checklist/checklist.module';
import { ConfigModule } from './config/config.module';
import { ContactModule } from './contact/contact.module';
import { CostsModule } from './costs/costs.module';
import { DestinationsModule } from './destinations/destinations.module';
import { ListingsModule } from './listings/listings.module';
import { QuestionsModule } from './questions/questions.module';
import { SearchesModule } from './searches/searches.module';
import { ShopsModule } from './shops/shops.module';
import { SourcesModule } from './sources/sources.module';
import { SyncModule } from './sync/sync.module';
import { TransitModule } from './transit/transit.module';

@Module({
  imports: [
    ChecklistModule,
    ConfigModule,
    ContactModule,
    CostsModule,
    DestinationsModule,
    ListingsModule,
    QuestionsModule,
    SearchesModule,
    ShopsModule,
    SourcesModule,
    SyncModule,
    TransitModule,
  ],
})
export class AppModule { }
