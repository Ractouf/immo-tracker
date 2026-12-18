import { Component, ElementRef, EventEmitter, HostListener, Output } from '@angular/core';
import { Badge } from '../../../shared/badge/badge';
import { ListingSearch } from '../../../shared/models/search.model';
import { SearchesService } from '../../../shared/services/searches.service';
import { SearchRow } from './search-row/search-row';

@Component({
  selector: 'app-searches',
  imports: [Badge, SearchRow],
  templateUrl: './searches.html',
  styleUrl: './searches.scss',
})
export class Searches {
  @Output() create = new EventEmitter<void>();
  @Output() manage = new EventEmitter<void>();
  @Output() editSearch = new EventEmitter<ListingSearch>();

  menuOpen = false;

  constructor(
    readonly searchesService: SearchesService,
    private readonly elementRef: ElementRef,
  ) { }

  toggleMenu(): void {
    this.menuOpen = !this.menuOpen;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.elementRef.nativeElement.contains(event.target as Node)) {
      this.menuOpen = false;
    }
  }

  newSearch(): void {
    this.menuOpen = false;
    this.create.emit();
  }

  edit(search: ListingSearch): void {
    this.menuOpen = false;
    this.editSearch.emit(search);
  }

  openModal(): void {
    this.menuOpen = false;
    this.manage.emit();
  }
}
