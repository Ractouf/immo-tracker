import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { QuestionsService } from './questions.service';

@Controller('questions')
export class QuestionsController {
  constructor(private readonly questionsService: QuestionsService) { }

  @Get()
  list() {
    return this.questionsService.list();
  }

  @Post()
  add(@Body() body: unknown) {
    return this.questionsService.add(body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.questionsService.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.questionsService.remove(id);
  }
}
