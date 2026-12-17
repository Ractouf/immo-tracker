import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { parseSearches } from './search.model';
import type { ListingPatch, ListingStatus } from './listing.model';
import { ListingsService } from './listings.service';

@Controller('listings')
export class ListingsController {
  constructor(private readonly listingsService: ListingsService) { }

  @Post('sync')
  sync(@Body() body: unknown) {
    return this.listingsService.sync(parseSearches(body));
  }

  @Get()
  findAll(@Query('status') status?: ListingStatus, @Query('removed') removed?: string) {
    if (removed === 'true') {
      return this.listingsService.findRemoved();
    }
    return this.listingsService.findByStatus(status);
  }

  /** The Doublons page: sure and likely duplicates, and merge groups that hold several flats. */
  @Get('merges')
  merges() {
    return this.listingsService.merges();
  }

  @Post('merges/not-same')
  notSame(@Body() body: { a: string; b: string }) {
    return this.listingsService.notSame(body.a, body.b);
  }

  @Post('merges/sure')
  async mergeSure() {
    return { merged: await this.listingsService.mergeSure() };
  }

  @Post('enrich')
  enrichAll() {
    return this.listingsService.enrichAll();
  }

  @Get(':id/page')
  page(@Param('id') id: string) {
    return this.listingsService.page(id);
  }

  @Get(':id/details')
  details(@Param('id') id: string) {
    return this.listingsService.details(id);
  }

  @Patch()
  updateMany(@Body() body: { updates: (ListingPatch & { id: string })[] }) {
    return this.listingsService.updateMany(body.updates ?? []);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: ListingPatch) {
    return this.listingsService.update(id, body);
  }

  @Post('merge')
  merge(@Body() body: { keepId: string; mergeId: string }) {
    return this.listingsService.merge(body.keepId, body.mergeId);
  }

  @Post('unmerge')
  unmerge(@Body() body: { id: string }) {
    return this.listingsService.unmerge(body.id);
  }
}
