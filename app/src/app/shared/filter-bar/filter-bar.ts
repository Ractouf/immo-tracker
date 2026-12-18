import { Component, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Badge } from '../badge/badge';
import { Dropdown } from '../dropdown/dropdown';
import { Filters } from '../filters/filters';
import { Paginator } from '../paginator/paginator';
import { Search } from '../search/search';
import { TableAttribute } from '../table/table.type';
import { filtersToParams, paramsToFilters } from '../utils/filter-params';
import { LISTING_SORT_FIELDS, ListingSortField, SortDirection } from '../utils/listing-sort';

@Component({
  selector: 'app-filter-bar',
  imports: [NgClass, FormsModule, Badge, Dropdown, Filters, Paginator, Search],
  templateUrl: './filter-bar.html',
  styleUrl: './filter-bar.scss',
})
export class FilterBar {
  @ViewChild('search') searchComponent!: Search;
  @ViewChild('filters') filtersComponent!: Filters;

  @Input() expanded = true;
  @Input() inline = false;
  @Input({ required: true }) items!: any[];
  @Input({ required: true }) filteredItems!: any[];
  @Input({ required: true }) attributes!: TableAttribute[];
  @Input() showSort = true;
  @Input() sortField!: ListingSortField;
  @Input() sortDirection!: SortDirection;
  @Input() showPaginator = false;
  @Input() page = 0;
  @Input() pageSize = 48;
  @Input() pageUrl?: (page: number) => string;
  @Output() filtered = new EventEmitter<any[]>();
  @Output() sortFieldChange = new EventEmitter<ListingSortField>();
  @Output() toggleSortDirection = new EventEmitter<void>();
  @Output() pageChange = new EventEmitter<number>();

  readonly sortFields = LISTING_SORT_FIELDS;

  refresh(items: any[], attributes: TableAttribute[]): void {
    this.searchComponent.array = items;
    this.searchComponent.attributes = attributes;
    this.filtersComponent.items = items;
    this.filtersComponent.attributes = attributes;
    this.searchComponent.search(0);
  }

  readParams(params: URLSearchParams, attributes: TableAttribute[]): void {
    this.searchComponent.searchBy = params.get('q') ?? '';
    this.filtersComponent.filters = paramsToFilters(params, attributes);
  }

  toParams(attributes: TableAttribute[]): URLSearchParams {
    const params = new URLSearchParams();
    const search = this.searchComponent.searchBy.trim();
    if (search) params.set('q', search);
    filtersToParams(this.filtersComponent.filters, attributes, params);
    return params;
  }
}
