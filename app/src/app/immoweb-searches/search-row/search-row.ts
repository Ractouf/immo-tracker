import { Component, EventEmitter, Inject, Input, LOCALE_ID, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ListingSearch, searchSummary } from '../../shared/models/search.model';
import { SearchesService } from '../../shared/services/searches.service';
import { Toggle } from '../../shared/toggle/toggle';

@Component({
  selector: 'app-search-row',
  imports: [FormsModule, Toggle],
  templateUrl: './search-row.html',
})
export class SearchRow {
  @Input({ required: true }) search!: ListingSearch;
  @Input({ required: true }) toggleId!: string;
  @Input() removable = false;
  @Output() edit = new EventEmitter<void>();
  @Output() remove = new EventEmitter<void>();

  constructor(
    readonly searchesService: SearchesService,
    @Inject(LOCALE_ID) private readonly locale: string,
  ) {}

  get summary(): string {
    return searchSummary(this.search, this.locale);
  }
}
