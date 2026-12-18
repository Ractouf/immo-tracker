import { Component } from '@angular/core';
import { Modal } from '../modal/modal';
import { ConfirmService } from './confirm.service';

@Component({
  selector: 'app-confirm',
  imports: [Modal],
  templateUrl: './confirm.html',
})
export class Confirm {
  constructor(readonly confirm: ConfirmService) { }
}
