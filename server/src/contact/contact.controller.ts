import { Body, Controller, Get, Put } from '@nestjs/common';
import { ContactService } from './contact.service';

@Controller('contact-profile')
export class ContactController {
  constructor(private readonly contactService: ContactService) { }

  @Get()
  get() {
    return this.contactService.get();
  }

  @Put()
  save(@Body() body: unknown) {
    return this.contactService.save(body);
  }
}
