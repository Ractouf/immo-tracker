import { Body, Controller, Delete, Get, Param, Put } from '@nestjs/common';
import { SearchesStore } from './searches.store';

@Controller('searches')
export class SearchesController {
  constructor(private readonly store: SearchesStore) { }

  @Get()
  list() {
    return this.store.list();
  }

  @Put(':id')
  put(@Param('id') id: string, @Body() body: unknown) {
    return this.store.put(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.store.remove(id);
  }
}
