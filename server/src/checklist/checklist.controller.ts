import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { ChecklistStore } from './checklist.store';

@Controller('checklist')
export class ChecklistController {
  constructor(private readonly store: ChecklistStore) { }

  @Get()
  list() {
    return this.store.list();
  }

  @Post()
  add(@Body() body: unknown) {
    return this.store.add(body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.store.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.store.remove(id);
  }
}
