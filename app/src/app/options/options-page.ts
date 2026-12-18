import { Component } from '@angular/core';
import { PageHeader } from '../shared/page-header/page-header';
import { CostsSettings } from './costs/costs-settings';
import { DestinationsSettings } from './destinations/destinations-settings';

@Component({
  selector: 'app-options-page',
  imports: [PageHeader, CostsSettings, DestinationsSettings],
  templateUrl: './options-page.html',
})
export class OptionsPage { }
