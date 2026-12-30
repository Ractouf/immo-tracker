import { Module } from '@nestjs/common';
import { ChecklistController } from './checklist.controller';
import { ChecklistService } from './checklist.service';

@Module({
  providers: [
    ChecklistService,
  ],
  controllers: [
    ChecklistController,
  ],
  exports: [
    ChecklistService,
  ],
})
export class ChecklistModule { }
