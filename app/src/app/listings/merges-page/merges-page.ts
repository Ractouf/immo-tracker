import { DatePipe, NgClass } from '@angular/common';
import { Component, EventEmitter, Inject, Input, LOCALE_ID, Output } from '@angular/core';
import { Badge } from '../../shared/badge/badge';
import { LISTING_STATUSES } from '../../shared/constants/listing-statuses';
import { Listing, MergePair, MergesOverview, SOURCE_LABELS, SuspiciousGroup } from '../../shared/models/listing.model';
import { formatPrice, PricePipe } from '../../shared/pipes/price.pipe';
import { ListingsService } from '../../shared/services/listings.service';
import { floorLabel } from '../../shared/utils/listing-details';

interface CompareRow {
  label: string;
  a: string;
  b: string;
  /** same: both known and equal; differ: both known and not; unknown: one is missing. */
  state: 'same' | 'differ' | 'unknown';
}

/**
 * The Doublons page: pairs of ads that may be one flat, side by side, to merge or keep apart, and merge groups
 * whose ads prove several flats, to split. Your "not the same" answers are kept: a pair never comes back.
 */
@Component({
  selector: 'app-merges-page',
  imports: [DatePipe, NgClass, PricePipe, Badge],
  templateUrl: './merges-page.html',
})
export class MergesPage {
  @Input() overview: MergesOverview | null = null;
  /** Something was merged, split or dismissed: the lists and this page reload. */
  @Output() changed = new EventEmitter<void>();

  busy = new Set<string>();
  error: string | null = null;
  showSure = false;

  constructor(
    private readonly listingsService: ListingsService,
    @Inject(LOCALE_ID) private readonly locale: string,
  ) { }

  pairKey(pair: MergePair): string {
    return `${pair.a.id}|${pair.b.id}`;
  }

  rows(pair: MergePair): CompareRow[] {
    const price = (n: number | null | undefined) => (n == null ? '' : formatPrice(n, this.locale));
    const address = (l: Listing) => [l.street, l.houseNumber].filter(Boolean).join(' ');
    const fields: [string, (l: Listing) => string][] = [
      ['Loyer', (l) => price(l.price)],
      ['Charges', (l) => price(l.monthlyCharges)],
      ['Surface', (l) => (l.netHabitableSurface ? `${l.netHabitableSurface} m²` : '')],
      ['Chambres', (l) => (l.bedroomCount == null ? '' : l.bedroomCount === 0 ? 'Studio' : String(l.bedroomCount))],
      ['Étage', (l) => floorLabel(l.floor) ?? ''],
      ['Adresse', address],
      ['PEB', (l) => l.peb ?? ''],
      ['Agence', (l) => l.agencyName ?? ''],
    ];
    return fields.map(([label, read]) => {
      const a = read(pair.a);
      const b = read(pair.b);
      const state = !a || !b ? 'unknown' : a.toLowerCase() === b.toLowerCase() ? 'same' : 'differ';
      return { label, a: a || '—', b: b || '—', state };
    });
  }

  sites(listing: Listing): string {
    return [...new Set([listing, ...(listing.groupHistory ?? [])].map((l) => SOURCE_LABELS[l.source]))].join(' + ');
  }

  statusLabel(listing: Listing): string {
    return listing.removedAt ? 'Disparue' : LISTING_STATUSES[listing.status].label;
  }

  pageUrl(listing: Listing): string {
    return `/annonce/${encodeURIComponent(listing.id)}`;
  }

  async merge(pair: MergePair): Promise<void> {
    // The one you already sorted keeps its choices (status, note, visit).
    const [keep, other] = pair.a.status !== 'pending' || pair.b.status === 'pending' ? [pair.a, pair.b] : [pair.b, pair.a];
    await this.run(this.pairKey(pair), () => this.listingsService.merge(keep.id, other.id));
  }

  async notSame(pair: MergePair): Promise<void> {
    await this.run(this.pairKey(pair), () => this.listingsService.notSame(pair.a.id, pair.b.id));
  }

  async mergeAllSure(): Promise<void> {
    await this.run('sure', () => this.listingsService.mergeSure());
  }

  /** Takes this ad out of its group; it becomes a listing of its own again. */
  async split(group: SuspiciousGroup, member: Listing): Promise<void> {
    await this.run(member.id, () => this.listingsService.unmerge(member.id));
  }

  sourceLabel(listing: Listing): string {
    return SOURCE_LABELS[listing.source];
  }

  floor(listing: Listing): string {
    return floorLabel(listing.floor) ?? '—';
  }

  memberAddress(member: Listing): string {
    return [member.street, member.houseNumber].filter(Boolean).join(' ') || '—';
  }

  private async run(key: string, action: () => Promise<unknown>): Promise<void> {
    this.busy.add(key);
    this.error = null;
    try {
      await action();
      this.changed.emit();
    } catch {
      this.error = 'L’opération a échoué, réessaie.';
    } finally {
      this.busy.delete(key);
    }
  }
}
