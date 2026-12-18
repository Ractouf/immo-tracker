import { Component } from '@angular/core';
import { ListingsStore } from '../services/listings-store.service';

@Component({
  selector: 'app-loading',
  templateUrl: './loading.html',
})
export class Loading {
  constructor(readonly store: ListingsStore) {}
}
