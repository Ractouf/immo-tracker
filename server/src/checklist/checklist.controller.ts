import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { ChecklistService } from './checklist.service';

@Controller('checklist')
export class ChecklistController {
  constructor(private readonly checklistService: ChecklistService) { }

  @Get()
  list() {
    return this.checklistService.list();
  }

  @Post()
  add(@Body() body: unknown) {
    return this.checklistService.add(body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.checklistService.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.checklistService.remove(id);
  }
}
