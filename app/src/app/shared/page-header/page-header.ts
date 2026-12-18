import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-page-header',
  templateUrl: './page-header.html',
  host: { class: 'sticky top-0 z-3 flex min-h-14 shrink-0 items-start gap-6 border-b border-gray-200 bg-white px-6 pt-2.5 pb-[9px]' },
})
export class PageHeader {
  @Input() title?: string;
}
