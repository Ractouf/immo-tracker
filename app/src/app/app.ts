import { Component } from '@angular/core';
import { ListingPage, listingIdFromPath } from './listing-page/listing-page';
import { Listings } from './listings/listings';

@Component({
  selector: 'app-root',
  imports: [Listings, ListingPage],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  /** /annonce/<id> opens that listing's page; every other address is the lists. */
  readonly listingId = listingIdFromPath(window.location.pathname);
}
