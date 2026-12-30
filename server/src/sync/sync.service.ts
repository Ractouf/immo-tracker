import { Injectable, Logger } from '@nestjs/common';
import { DestinationsService } from '../destinations/destinations.service';
import type { FetchedListing, Listing, ListingSource, SyncSummary } from '../listings/listing.type';
import { ListingsStoreService } from '../listings/listings-store.service';
import { autoMergeAll } from '../listings/helpers/groups.helper';
import type { ListingSearch } from '../searches/search.type';
import { isShortRun } from './helpers/short-runs.helper';
import type { SearchResult, SourceAdapter } from '../sources/source.type';
import { SourcesService } from '../sources/sources.service';
import { ShopsService } from '../shops/shops.service';
import { TransitService } from '../transit/transit.service';
import { mapWithConcurrency } from '../common/utils/concurrency.helper';
import { BidditService, FINAL_SALE_STATUSES } from './biddit.service';

const BLANK: Pick<
  Listing,
  | 'propertyType' | 'subtype' | 'locality' | 'postalCode' | 'street' | 'houseNumber' | 'latitude' | 'longitude' | 'bedroomCount'
  | 'netHabitableSurface' | 'landSurface' | 'pictureUrl' | 'flagMain' | 'agencyName' | 'peb'
> = {
  propertyType: null, subtype: null, locality: null, postalCode: null, street: null, houseNumber: null, latitude: null, longitude: null,
  bedroomCount: null, netHabitableSurface: null, landSurface: null, pictureUrl: null, flagMain: null, agencyName: null, peb: null,
};

interface Run {
  search: ListingSearch;
  adapter: SourceAdapter;
  result: SearchResult;
}

interface Fetched {
  item: FetchedListing;
  searchIds: Set<string>;
}

@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);
  private jobs: Promise<unknown> = Promise.resolve();
  private currentSync: { key: string; result: Promise<SyncSummary> } | null = null;

  constructor(
    private readonly listingsStoreService: ListingsStoreService,
    private readonly sourcesService: SourcesService,
    private readonly transitService: TransitService,
    private readonly shopsService: ShopsService,
    private readonly destinationsService: DestinationsService,
    private readonly bidditService: BidditService,
  ) { }

  sync(searches: ListingSearch[]): Promise<SyncSummary> {
    const plan = searches.flatMap((search) => this.sourcesService.pick(search.sources).map((adapter) => ({ search, adapter })));
    const key = JSON.stringify(searches);
    if (this.currentSync?.key === key) return this.currentSync.result;
    const result = this.enqueue(() => this.runSync(plan)).finally(() => {
      if (this.currentSync?.result === result) this.currentSync = null;
    });
    this.currentSync = { key, result };
    return result;
  }

  enrichAll(): Promise<{ detailsFilled: number; detailsFailed: number; transit: number; shops: number }> {
    return this.enqueue(async () => {
      const all = await this.listingsStoreService.readAll();
      const result = await this.enrich(all);
      return this.save(all, () => result);
    });
  }

  refreshCommutes(): Promise<void> {
    return this.enqueue(async () => {
      const all = await this.listingsStoreService.readAll();
      await this.destinationsService.fill(all);
      await this.save(all, () => undefined);
    });
  }

  private async runSync(plan: Omit<Run, 'result'>[]): Promise<SyncSummary> {
    const started = performance.now();
    const now = new Date().toISOString();
    const runs = await this.timed('Searches', () => this.searchAll(plan), (r) => `${r.length} run(s)`);
    const fetched = collect(runs);
    const existing = await this.listingsStoreService.readAll();
    const byId = new Map(existing.map((l) => [l.id, l]));
    const { nouvelles, misesAJour } = this.applyFetched(byId, fetched, now);
    const { disparues, shortSources } = await this.timed('Removal check', () => this.markRemoved(byId, existing, fetched, runs, now), (r) => `${r.disparues} gone`);

    const all = [...byId.values()];
    await this.timed('Removal reasons', () => this.classifyRemovals(all), (n) => `${n} checked`);
    await this.enrich(all);
    await this.timed('Public sales', () => this.refreshPublicSales(all, now), (n) => `${n} refreshed`);
    const fusionnees = await this.timed('Save and auto-merge', () => this.save(all, autoMergeAll), (n) => `${n} merged`);
    this.logger.log(`Sync done in ${seconds(started)}: ${fetched.size} fetched, ${nouvelles} new, ${misesAJour} updated, ${disparues} gone, ${all.length} total`);

    const failedSources = unique(runs.filter((run) => run.result.failed).map((run) => run.adapter.source));
    return { nouvelles, misesAJour, disparues, fusionnees, ...(failedSources.length ? { failedSources } : {}), ...(shortSources.length ? { shortSources } : {}) };
  }

  private searchAll(plan: Omit<Run, 'result'>[]): Promise<Run[]> {
    return Promise.all(
      plan.map(async ({ search, adapter }) => ({
        search,
        adapter,
        result: await this.timed(`[${search.id}] ${adapter.source} search`, () => adapter.search(search), (r) => `${r.listings.length} listing(s)`).catch((error: Error): SearchResult => {
          this.logger.warn(`[${search.id}] ${adapter.source} failed: ${error.message}`);
          return { listings: [], complete: false, failed: true };
        }),
      })),
    );
  }

  private applyFetched(byId: Map<string, Listing>, fetched: Map<string, Fetched>, now: string): { nouvelles: number; misesAJour: number } {
    let nouvelles = 0;
    let misesAJour = 0;
    for (const { item, searchIds } of fetched.values()) {
      const current = byId.get(item.id);
      const known = defined(current?.manualAddress ? withoutAddress(item) : item);
      if (!current) {
        nouvelles += 1;
        byId.set(item.id, {
          ...BLANK,
          ...known,
          priceHistory: item.price !== null ? [{ date: now, price: item.price }] : [],
          firstSeenAt: now,
          lastSeenAt: now,
          updatedAt: now,
          status: 'pending',
          removedAt: null,
          groupId: item.id,
          toVisit: false,
          ownerNote: null,
          searchIds: [...searchIds],
        });
        continue;
      }

      const lastRecordedPrice = current.priceHistory.at(-1)?.price ?? null;
      const priceChanged = item.price !== null && item.price !== lastRecordedPrice;
      const reappeared = !!current.removedAt;
      if (priceChanged || reappeared) misesAJour += 1;
      byId.set(item.id, {
        ...current,
        ...known,
        detailsFetchedAt: priceChanged ? undefined : current.detailsFetchedAt,
        lastSeenAt: now,
        updatedAt: priceChanged || reappeared ? now : current.updatedAt,
        removedAt: null,
        removedReason: undefined,
        searchIds: unique([...(current.searchIds ?? []), ...searchIds]),
        priceHistory: priceChanged ? [...current.priceHistory, { date: now, price: item.price! }] : current.priceHistory,
      });
    }
    return { nouvelles, misesAJour };
  }

  private async markRemoved(
    byId: Map<string, Listing>,
    existing: Listing[],
    fetched: Map<string, Fetched>,
    runs: Run[],
    now: string,
  ): Promise<{ disparues: number; shortSources: ListingSource[] }> {
    const tracked = (source: string, searchId: string) =>
      existing.filter((l) => !l.removedAt && l.source === source && l.searchIds?.includes(searchId)).length;
    const shortRuns = runs.filter((run) => run.result.complete && isShortRun(run.result.listings.length, tracked(run.adapter.source, run.search.id)));
    for (const run of shortRuns) {
      this.logger.warn(`[${run.search.id}] ${run.adapter.source}: ${run.result.listings.length} listings for ${tracked(run.adapter.source, run.search.id)} tracked, removal check skipped`);
    }
    const checked = new Set(runs.filter((run) => run.result.complete && !shortRuns.includes(run)).map((run) => `${run.adapter.source}|${run.search.id}`));
    const ranSources = new Set(runs.map((run) => run.adapter.source));
    const missing = [...byId.values()].filter(
      (l) =>
        !l.removedAt &&
        !fetched.has(l.id) &&
        ranSources.has(l.source) &&
        (l.searchIds?.length ? l.searchIds.some((id) => checked.has(`${l.source}|${id}`)) : checked.size > 0),
    );

    if (missing.length) this.logger.log(`Checking ${missing.length} listing(s) missing from results`);
    const gone = await mapWithConcurrency(missing, 3, (l) => this.sourcesService.of(l.source).isGone(l.url));
    let disparues = 0;
    for (const [index, listing] of missing.entries()) {
      const reason = gone[index];
      if (!reason) continue;
      listing.removedAt = now;
      listing.removedReason = reason;
      listing.updatedAt = now;
      disparues += 1;
    }
    return { disparues, shortSources: unique(shortRuns.map((run) => run.adapter.source)) };
  }

  private async classifyRemovals(all: Listing[]): Promise<number> {
    const liveGroups = new Set(all.filter((l) => !l.removedAt).map((l) => l.groupId));
    const unknown = all.filter((l) => l.removedAt && !l.removedReason && liveGroups.has(l.groupId) && this.sourcesService.find(l.source));
    const reasons = await mapWithConcurrency(unknown, 3, (l) => this.sourcesService.of(l.source).isGone(l.url));
    unknown.forEach((listing, index) => (listing.removedReason = reasons[index] ?? 'offline'));
    return unknown.length;
  }

  private async enrich(all: Listing[]): Promise<{ detailsFilled: number; detailsFailed: number; transit: number; shops: number }> {
    const { filled, failed } = await this.timed('Details', () => this.fillDetails(all), (r) => `${r.filled}/${r.filled + r.failed} read`);
    const transit = await this.timed('Transit stops', () => this.fillTransit(all), (n) => `${n} listing(s)`);
    const shops = await this.timed('Shops', () => this.fillShops(all), (n) => `${n} listing(s)`);
    await this.timed('Commutes', () => this.destinationsService.fill(all), (n) => `${n} listing(s)`).catch((error: Error) => this.logger.warn(`Commutes skipped: ${error.message}`));
    return { detailsFilled: filled, detailsFailed: failed, transit, shops };
  }

  private async fillDetails(all: Listing[]): Promise<{ filled: number; failed: number }> {
    const todo = all.filter((l) => !l.removedAt && this.sourcesService.find(l.source) && (!l.detailsFetchedAt || l.chargesText === undefined || l.description === undefined));
    const details = await mapWithConcurrency(todo, 3, (l) => this.sourcesService.of(l.source).fetchDetails(l.url, l.price).catch(() => undefined));
    let filled = 0;
    for (const [index, listing] of todo.entries()) {
      const found = details[index];
      if (!found) continue;
      Object.assign(listing, defined(listing.manualAddress ? withoutAddress(found) : found));
      filled += 1;
    }
    return { filled, failed: todo.length - filled };
  }

  private async fillTransit(all: Listing[]): Promise<number> {
    const live = all.filter((l) => !l.removedAt);
    try {
      for (const listing of live) listing.transit = await this.transitService.nearby(listing.latitude, listing.longitude);
      return live.length;
    } catch (error) {
      this.logger.warn(`Transit skipped: ${(error as Error).message}`);
      return 0;
    }
  }

  private async fillShops(all: Listing[]): Promise<number> {
    const live = all.filter((l) => !l.removedAt);
    try {
      for (const listing of live) listing.shops = await this.shopsService.nearby(listing.latitude, listing.longitude);
      return live.length;
    } catch (error) {
      this.logger.warn(`Shops skipped: ${(error as Error).message}`);
      return 0;
    }
  }

  private async refreshPublicSales(all: Listing[], now: string): Promise<number> {
    const due = all.filter((listing) => this.publicSaleDue(listing, now));
    await mapWithConcurrency(due, 3, (listing) => this.refreshPublicSale(listing));
    return due.length;
  }

  private async timed<T>(step: string, work: () => Promise<T>, detail: (result: T) => string): Promise<T> {
    const started = performance.now();
    const result = await work();
    this.logger.log(`${step}: ${detail(result)} in ${seconds(started)}`);
    return result;
  }

  private publicSaleDue(listing: Listing, now: string): boolean {
    if (!listing.isAuction || listing.removedAt || !this.sourcesService.find(listing.source)?.fetchPublicSaleUrl) return false;
    const sale = listing.publicSale;
    if (!sale) return true;
    if (!sale.url || FINAL_SALE_STATUSES.includes(sale.status ?? '')) return false;
    return !sale.startAt || sale.startAt <= now;
  }

  private async refreshPublicSale(listing: Listing): Promise<void> {
    const url = listing.publicSale?.url ?? (await this.sourcesService.of(listing.source).fetchPublicSaleUrl!(listing.url));
    const sale = url ? await this.bidditService.fetchSale(url) : null;
    listing.publicSale = { status: null, startAt: null, endAt: null, currentPrice: null, finalPrice: null, ...listing.publicSale, ...withoutNulls(sale ?? {}), url };
  }

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.jobs.then(job);
    this.jobs = run.catch(() => undefined);
    return run;
  }

  private save<T>(worked: Listing[], finish: (all: Listing[]) => T): Promise<T> {
    return this.listingsStoreService.update((all) => {
      const current = new Map(all.map((l) => [l.id, l]));
      for (const listing of worked) {
        const { status, toVisit, visit, reviewedAt, ownerNote, groupId, splitFrom } = current.get(listing.id) ?? listing;
        Object.assign(listing, { status, toVisit, visit, reviewedAt, ownerNote, groupId, splitFrom });
      }
      all.splice(0, all.length, ...worked);
      return finish(all);
    });
  }
}

function collect(runs: Run[]): Map<string, Fetched> {
  const fetched = new Map<string, Fetched>();
  for (const { search, result } of runs) {
    for (const item of result.listings) {
      const entry = fetched.get(item.id);
      if (entry) entry.searchIds.add(search.id);
      else fetched.set(item.id, { item, searchIds: new Set([search.id]) });
    }
  }
  return fetched;
}

function seconds(started: number): string {
  return `${((performance.now() - started) / 1000).toFixed(1)} s`;
}

function unique<T>(values: Iterable<T>): T[] {
  return [...new Set(values)];
}

function withoutNulls<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null)) as Partial<T>;
}

function withoutAddress<T extends object>(value: T): T {
  return { ...value, street: undefined, houseNumber: undefined, postalCode: undefined, latitude: undefined, longitude: undefined };
}

function defined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}
