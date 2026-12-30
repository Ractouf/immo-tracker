import { Component } from '@angular/core';
import { AgenciesPage } from './agencies/agencies-page';
import { ComparePage } from './compare/compare-page';
import { Listings } from './listings/listings';
import { MapPage } from './map/map-page';
import { OptionsPage } from './options/options-page';
import { CompareBar } from './shared/compare-bar/compare-bar';
import { Confirm } from './shared/confirm/confirm';
import { PATHS } from './shared/constants/paths';
import { ListingModals } from './shared/listing-modals/listing-modals';
import { Loading } from './shared/loading/loading';
import { Sidebar } from './shared/sidebar/sidebar';
import { DuplicatesPage } from './duplicates/duplicates-page';
import { VisitsPage } from './visits/visits-page';

@Component({
  selector: 'app-root',
  imports: [CompareBar, Confirm, Listings, VisitsPage, DuplicatesPage, AgenciesPage, MapPage, OptionsPage, ComparePage, ListingModals, Loading, Sidebar],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  readonly PATHS = PATHS;
  readonly path = window.location.pathname.replace(/\/$/, '');
}
