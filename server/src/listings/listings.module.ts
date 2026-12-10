import { Module } from '@nestjs/common';
import { ConfigController } from '../config.controller';
import { BidditService } from './biddit.service';
import { ImmowebService } from './immoweb.service';
import { ListingsController } from './listings.controller';
import { ListingsService } from './listings.service';
import { ListingsStore } from './listings.store';

@Module({
  controllers: [ListingsController, ConfigController],
  providers: [ListingsService, ListingsStore, ImmowebService, BidditService],
})
export class ListingsModule { }
