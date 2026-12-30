import { Component } from '@angular/core';
import { PATHS } from '../constants/paths';
import { CompareService } from '../services/compare.service';

@Component({
  selector: 'app-compare-bar',
  host: { class: 'pointer-events-none fixed inset-x-0 bottom-4 z-20 flex justify-center' },
  template: `
    @if (compare.ids.length && path !== PATHS.compare) {
      <div class="pointer-events-auto flex items-center gap-3 rounded-xl border border-gray-200 bg-white py-2 pl-4 pr-2 shadow-lg">
        <span class="text-sm text-gray-700"><i class="fas fa-scale-balanced mr-1.5 text-blue-600"></i>{{ compare.ids.length }}/{{ compare.max }} à comparer</span>
        <a class="primary small" [href]="PATHS.compare">Comparer</a>
        <button type="button" class="icon" title="Vider la sélection" (click)="compare.clear()"><i class="fas fa-xmark"></i></button>
      </div>
    }
  `,
})
export class CompareBar {
  readonly PATHS = PATHS;
  readonly path = window.location.pathname.replace(/\/$/, '');

  constructor(readonly compare: CompareService) { }
}
