import { Injectable } from '@angular/core';
import { TemplateService } from './template.service';

@Injectable({ providedIn: 'root' })
export class QuestionsService extends TemplateService {
  protected readonly url = '/api/questions';
}
