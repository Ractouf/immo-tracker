import { NgClass } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Searches } from './searches/searches';
import { Badge } from '../../shared/badge/badge';
import { PageHeader } from '../../shared/page-header/page-header';
import { LISTING_CATEGORIES, LISTING_STATUSES, ListingCategory } from '../../shared/constants/listing-statuses';
import { SaveState } from '../../shared/enums/save-state.enum';
import { ListingSearch } from '../../shared/models/search.model';
import { SearchesService } from '../../shared/services/searches.service';
import { isPlainLeftClick } from '../../shared/utils/plain-click';

export type Tab = ListingCategory;

@Component({
  selector: 'app-header',
  imports: [Badge, NgClass, PageHeader, Searches],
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
  @Output() editSearch = new EventEmitter<ListingSearch>();

  readonly SaveState = SaveState;
  readonly tabs: { id: Tab; label: string }[] = LISTING_CATEGORIES.map((id) => ({ id, label: LISTING_STATUSES[id].label }));

  constructor(readonly searchesService: SearchesService) {}

  onTabClick(event: MouseEvent, tab: Tab): void {
    if (!isPlainLeftClick(event)) return;
    event.preventDefault();
    this.tabChange.emit(tab);
  }
}
