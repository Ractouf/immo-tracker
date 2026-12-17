import { NgClass } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Searches } from '../../immoweb-searches/immoweb-searches';
import { Badge } from '../../shared/badge/badge';
import { LISTING_CATEGORIES, LISTING_STATUSES, ListingCategory } from '../../shared/constants/listing-statuses';
import { SaveState } from '../../shared/enums/save-state.enum';
import { ListingSearch } from '../../shared/models/search.model';
import { SearchesService } from '../../shared/services/searches.service';
import { isPlainLeftClick } from '../../shared/utils/plain-click';

export type Tab = ListingCategory | 'swipe' | 'visits' | 'merges' | 'agencies' | 'map';

@Component({
  selector: 'app-header',
  imports: [Badge, NgClass, Searches],
  templateUrl: './header.html',
})
export class Header {
  @Input({ required: true }) activeTab!: Tab;
  @Input({ required: true }) counts!: Record<Tab, number>;
  @Input({ required: true }) tabUrl!: (tab: Tab) => string;
  @Input() filtersExpanded = false;
  @Input() activeFilterCount = 0;
  @Input() syncState = SaveState.Neutral;
  @Output() tabChange = new EventEmitter<Tab>();
  @Output() toggleFilters = new EventEmitter<void>();
  @Output() sync = new EventEmitter<void>();
  @Output() newSearch = new EventEmitter<void>();
  @Output() manageSearches = new EventEmitter<void>();
  @Output() manageDestinations = new EventEmitter<void>();
  @Output() manageCosts = new EventEmitter<void>();
  @Output() editSearch = new EventEmitter<ListingSearch>();

  readonly SaveState = SaveState;
  readonly tabs: { id: Tab; label: string; counted: boolean }[] = [
    { id: 'swipe', label: 'Découvrir', counted: true },
    ...LISTING_CATEGORIES.map((id) => ({ id, label: LISTING_STATUSES[id].label, counted: true })),
    { id: 'visits', label: 'Visites', counted: true },
    { id: 'merges', label: 'Doublons', counted: true },
    { id: 'agencies', label: 'Agences', counted: false },
    { id: 'map', label: 'Carte', counted: false },
  ];

  constructor(readonly searchesService: SearchesService) {}

  onTabClick(event: MouseEvent, tab: Tab): void {
    if (!isPlainLeftClick(event)) return;
    event.preventDefault();
    this.tabChange.emit(tab);
  }
}
