import { Body, Controller, Delete, Get, Param, Put } from '@nestjs/common';
import { SearchesService } from './searches.service';

@Controller('searches')
export class SearchesController {
  constructor(private readonly searchesService: SearchesService) { }

  @Get()
  list() {
    return this.searchesService.list();
  }

  @Put(':id')
  put(@Param('id') id: string, @Body() body: unknown) {
    return this.searchesService.put(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.searchesService.remove(id);
  }
}
