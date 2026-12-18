import { Component, Inject, Input, LOCALE_ID } from '@angular/core';
import { Listing } from '../models/listing.model';
import { formatPrice } from '../pipes/price.pipe';

interface Spec {
  icon: string;
  value: string;
  title: string;
}

@Component({
  selector: 'app-listing-specs',
  template: `
    @for (spec of specs; track spec.icon) {
      <span class="relative z-2 inline-flex items-center gap-1" [title]="spec.title"><i class="fas text-gray-400" [class]="'fa-' + spec.icon"></i>{{ spec.value }}</span>
    }
  `,
  host: { class: 'flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600' },
})
export class ListingSpecs {
  @Input({ required: true })
  set listing(value: Listing) {
    const pricePerSqm = value.price !== null && value.netHabitableSurface ? Math.round(value.price / value.netHabitableSurface) : null;
    this.specs = [
      value.bedroomCount !== null && { icon: 'bed', value: `${value.bedroomCount}`, title: 'Chambres' },
      value.netHabitableSurface !== null && { icon: 'ruler-combined', value: `${value.netHabitableSurface} m²`, title: 'Surface habitable' },
      !!value.landSurface && { icon: 'tree', value: `${value.landSurface} m²`, title: 'Terrain' },
      pricePerSqm !== null && { icon: 'tag', value: `${formatPrice(pricePerSqm, this.locale)}/m²`, title: 'Prix au m² habitable' },
    ].filter((spec): spec is Spec => !!spec);
  }

  specs: Spec[] = [];

  constructor(@Inject(LOCALE_ID) private readonly locale: string) {}
}
