import { Module } from '@nestjs/common';
import { CostsController } from './costs.controller';
import { CostsService } from './costs.service';

@Module({
  providers: [
    CostsService,
  ],
  controllers: [
    CostsController,
  ],
  exports: [
    CostsService,
  ],
})
export class CostsModule { }
