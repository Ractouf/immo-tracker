import { DatePipe } from '@angular/common';
import { Component, Input } from '@angular/core';
import { PriceHistoryEntry } from '../../models/listing.model';
import { DATE_FORMATS } from '../../constants/date-formats';
import { PricePipe } from '../../pipes/price.pipe';
import { distinctPriceHistory } from '../../utils/price-history';

@Component({
  selector: 'app-price',
  imports: [DatePipe, PricePipe],
  templateUrl: './price.html',
})
export class Price {
  readonly dates = DATE_FORMATS;
  @Input({ required: true }) price: number | null = null;
  @Input() perMonth = false;
  @Input() set history(value: PriceHistoryEntry[]) {
    this.entries = distinctPriceHistory(value ?? []);
  }

  entries: PriceHistoryEntry[] = [];

  get highestPrice(): number | null {
    if (this.price === null || this.entries.length === 0) return null;
    const highest = Math.max(...this.entries.map((entry) => entry.price));
    return highest > this.price ? highest : null;
  }
}
