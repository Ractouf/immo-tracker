import { Body, Controller, Get, Put } from '@nestjs/common';
import { ContactProfileStore } from './contact-profile.store';

@Controller('contact-profile')
export class ContactController {
  constructor(private readonly store: ContactProfileStore) { }

  @Get()
  get() {
    return this.store.get();
  }

  @Put()
  save(@Body() body: unknown) {
    return this.store.save(body);
  }
}
