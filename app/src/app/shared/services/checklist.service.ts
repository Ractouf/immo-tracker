import { Injectable } from '@angular/core';
import { TemplateService } from './template.service';

@Injectable({ providedIn: 'root' })
export class ChecklistService extends TemplateService {
  protected readonly url = '/api/checklist';
}
