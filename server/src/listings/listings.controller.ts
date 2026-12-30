import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type { ListingPatch, ListingStatus } from './listing.model';
import { ListingsService } from './listings.service';

@Controller('listings')
export class ListingsController {
  constructor(private readonly listingsService: ListingsService) { }

  @Get()
  findAll(@Query('status') status?: ListingStatus, @Query('removed') removed?: string) {
    if (removed === 'true') {
      return this.listingsService.findRemoved();
    }
    return this.listingsService.findByStatus(status);
  }

  @Get('duplicates')
  duplicates() {
    return this.listingsService.duplicates();
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: ListingPatch) {
    return this.listingsService.update(id, body);
  }

  @Post('merge')
  merge(@Body() body: { keepId: string; mergeId: string }) {
    return this.listingsService.merge(body.keepId, body.mergeId);
  }

  @Post('different')
  markDifferent(@Body() body: { aId: string; bId: string }) {
    return this.listingsService.markDifferent(body.aId, body.bId);
  }

  @Post('unmerge')
  unmerge(@Body() body: { id: string }) {
    return this.listingsService.unmerge(body.id);
  }
}
