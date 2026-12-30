import { Module } from '@nestjs/common';
import { SearchesController } from './searches.controller';
import { SearchesService } from './searches.service';

@Module({
  providers: [
    SearchesService,
  ],
  controllers: [
    SearchesController,
  ],
  exports: [
    SearchesService,
  ],
})
export class SearchesModule { }
