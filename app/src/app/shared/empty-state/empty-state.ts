import { Component, Input } from '@angular/core';

export interface EmptyMessage {
  icon: string;
  text: string;
}

@Component({
  selector: 'app-empty-state',
  host: { class: 'flex flex-col items-center gap-2 text-center', '[class.py-16]': '!compact', '[class.py-6]': 'compact' },
  template: `
    <i class="fas text-gray-300" [class]="'fa-' + icon" [class.text-4xl]="!compact" [class.text-2xl]="compact"></i>
    <p class="text-gray-700" [class.text-sm]="compact">{{ text }}</p>
    <ng-content />
  `,
})
export class EmptyState {
  @Input({ required: true }) icon!: string;
  @Input({ required: true }) text!: string;
  @Input() compact = false;
}
