import { Module } from '@nestjs/common';
import { ImmowebBrowserService } from './immoweb-browser.service';
import type { SourceAdapter } from './source.type';
import { SourcesController } from './sources.controller';
import { SOURCES, SourcesService } from './sources.service';

@Module({
  providers: [
    ImmowebBrowserService,
    ...SOURCES,
    {
      provide: SourcesService,
      useFactory: (...adapters: SourceAdapter[]) => new SourcesService(adapters),
      inject: [...SOURCES],
    },
  ],
  controllers: [
    SourcesController,
  ],
  exports: [
    SourcesService,
  ],
})
export class SourcesModule { }
