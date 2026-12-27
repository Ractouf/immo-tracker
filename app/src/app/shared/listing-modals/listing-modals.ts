import { Component } from '@angular/core';
import { ListingsStore } from '../services/listings-store.service';
import { ContactModal } from './contact-modal/contact-modal';
import { DetailModal } from './detail-modal/detail-modal';
import { MergeModal } from './merge-modal/merge-modal';

@Component({
  selector: 'app-listing-modals',
  imports: [ContactModal, DetailModal, MergeModal],
  templateUrl: './listing-modals.html',
})
export class ListingModals {
  constructor(readonly store: ListingsStore) { }
}
