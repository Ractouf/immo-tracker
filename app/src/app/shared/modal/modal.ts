import { Component, EventEmitter, Input, Output } from '@angular/core';
import { BackdropCloseDirective } from '../directives/backdrop-close.directive';

@Component({
  selector: 'app-modal',
  imports: [BackdropCloseDirective],
  templateUrl: './modal.html',
})
export class Modal {
  @Input({ required: true }) title!: string;
  @Output() close = new EventEmitter<void>();
}
