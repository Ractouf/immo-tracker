import { Component } from '@angular/core';
import { ListingsStore } from '../services/listings-store.service';
import { DetailModal } from './detail-modal/detail-modal';
import { MergeModal } from './merge-modal/merge-modal';

@Component({
  selector: 'app-listing-modals',
  imports: [DetailModal, MergeModal],
  templateUrl: './listing-modals.html',
})
export class ListingModals {
  constructor(readonly store: ListingsStore) { }
}
