import { isShortRun } from './short-runs';
import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CostSettingsStore } from '../costs/cost-settings.store';
import { CommuteService } from '../commute/commute.service';
import { SearchResult, SOURCE_ADAPTERS, SourceAdapter } from '../sources/source';
import { ImmowebSource } from '../sources/immoweb.source';
import { TransitService } from '../transit/transit.service';
import { mapWithConcurrency } from '../utils/concurrency';
import { AdSnapshot, CostSettings, FetchedListing, Listing, ListingPatch, ListingSource, ListingStatus, MergePair, MergesOverview, SyncSummary } from './listing.model';
import { BidditService, FINAL_SALE_STATUSES } from './biddit.service';
import { MergeDecisionsStore } from './merge-decisions.store';
import { TextSimilarity, candidateGroupPairs, compareGroups, groupConflicts } from './merge-finder';
import { compareListings, shingleSimilarity, shingles, strongestChoice } from './merge-match';
import { AdsStore } from './ads.store';
import { ListingsStore } from './listings.store';
import { ListingSearch } from './search.model';
import { trueCost } from './true-cost';
import { OPEN_STAGES, applyVisitPatch } from './visits';

/** Summary fields a site may not give in its search results: null until the ad is read. */
const BLANK: Pick<
  Listing,
  | 'propertyType' | 'subtype' | 'locality' | 'postalCode' | 'street' | 'houseNumber' | 'latitude' | 'longitude' | 'bedroomCount'
  | 'netHabitableSurface' | 'landSurface' | 'pictureUrl' | 'flagMain' | 'agencyName' | 'peb'
> = {
  propertyType: null, subtype: null, locality: null, postalCode: null, street: null, houseNumber: null, latitude: null, longitude: null,
  bedroomCount: null, netHabitableSurface: null, landSurface: null, pictureUrl: null, flagMain: null, agencyName: null, peb: null,
};

@Injectable()
export class ListingsService {
  private readonly logger = new Logger(ListingsService.name);
  private readonly adapters: Map<ListingSource, SourceAdapter>;
  /** Jobs that spend minutes on the network (sync, enrich, commutes) run one after the other. */
  private jobs: Promise<unknown> = Promise.resolve();
  private currentSync: { key: string; result: Promise<SyncSummary> } | null = null;

  constructor(
    private readonly store: ListingsStore,
    @Inject(SOURCE_ADAPTERS) adapters: SourceAdapter[],
    private readonly transit: TransitService,
    private readonly commute: CommuteService,
    private readonly costs: CostSettingsStore,
    private readonly ads: AdsStore,
    private readonly decisions: MergeDecisionsStore,
    private readonly immoweb: ImmowebSource,
    private readonly biddit: BidditService,
  ) {
    this.adapters = new Map(adapters.map((a) => [a.source, a]));
  }

  /** Runs every search on every site, then reads new ads, adds transit and commutes, and merges cross-site duplicates. */
  sync(searches: ListingSearch[]): Promise<SyncSummary> {
    // Asking again while the same sync runs (second click, page reload) waits for that one.
    const key = JSON.stringify(searches);
    if (this.currentSync?.key === key) return this.currentSync.result;
    const result = this.enqueue(() => this.runSync(searches)).finally(() => {
      if (this.currentSync?.result === result) this.currentSync = null;
    });
    this.currentSync = { key, result };
    return result;
  }

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.jobs.then(job);
    this.jobs = run.catch(() => undefined);
    return run;
  }

  /** Saves a long job's listings with the choices as they are now: you may have triaged or merged while it ran. */
  private save<T>(worked: Listing[], finish: (all: Listing[]) => T): Promise<T> {
    return this.store.update((all) => {
      const current = new Map(all.map((l) => [l.id, l]));
      for (const listing of worked) {
        const { status, toVisit, visit, reviewedAt, ownerNote, groupId } = current.get(listing.id) ?? listing;
        Object.assign(listing, { status, toVisit, visit, reviewedAt, ownerNote, groupId });
      }
      all.splice(0, all.length, ...worked);
      return finish(all);
    });
  }

  private async runSync(searches: ListingSearch[]): Promise<SyncSummary> {
    const now = new Date().toISOString();
    const runs = searches.flatMap((search) => [...this.adapters.values()].map((adapter) => ({ search, adapter })));
    const results = await Promise.all(
      runs.map(({ search, adapter }) =>
        adapter.search(search).catch((error: Error): SearchResult => {
          this.logger.warn(`[${search.id}] ${adapter.source} failed: ${error.message}`);
          return { listings: [], complete: false, failed: true };
        }),
      ),
    );
    const failedSources = [...new Set(runs.filter((_, i) => results[i].failed).map((r) => r.adapter.source))];

    const fetchedById = new Map<string, { item: FetchedListing; searchIds: Set<string> }>();
    for (const [index, { search }] of runs.entries()) {
      for (const item of results[index].listings) {
        const entry = fetchedById.get(item.id);
        if (entry) entry.searchIds.add(search.id);
        else fetchedById.set(item.id, { item, searchIds: new Set([search.id]) });
      }
    }

    const existing = await this.store.readAll();
    const byId = new Map(existing.map((l) => [l.id, l]));
    const created = new Set<string>();
    let nouvelles = 0;
    let misesAJour = 0;

    for (const { item, searchIds } of fetchedById.values()) {
      const current = byId.get(item.id);
      const known = defined(item);

      if (!current) {
        nouvelles += 1;
        created.add(item.id);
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
        // A new price can come with new charges: read the ad again.
        detailsFetchedAt: priceChanged ? undefined : current.detailsFetchedAt,
        lastSeenAt: now,
        updatedAt: priceChanged || reappeared ? now : current.updatedAt,
        removedAt: null,
        searchIds: [...new Set([...(current.searchIds ?? []), ...searchIds])],
        priceHistory: priceChanged ? [...current.priceHistory, { date: now, price: item.price! }] : current.priceHistory,
      });
    }

    // Unseen listings are checked for removal only when their site's run of one of their searches was complete,
    // and not suspiciously short: checking hundreds of ads one by one is what makes such a sync slow.
    const tracked = (source: string, searchId: string) =>
      existing.filter((l) => !l.removedAt && l.source === source && l.searchIds?.includes(searchId)).length;
    const shortRuns = runs.filter(({ search, adapter }, i) => results[i].complete && isShortRun(results[i].listings.length, tracked(adapter.source, search.id)));
    for (const { search, adapter } of shortRuns) {
      const index = runs.findIndex((r) => r.search === search && r.adapter === adapter);
      this.logger.warn(`[${search.id}] ${adapter.source}: ${results[index].listings.length} ads for ${tracked(adapter.source, search.id)} tracked, removal check skipped`);
    }
    const shortSources = [...new Set(shortRuns.map((r) => r.adapter.source))];
    const completeRuns = new Set(
      runs.filter((run, i) => results[i].complete && !shortRuns.includes(run)).map(({ search, adapter }) => `${adapter.source}|${search.id}`),
    );
    const missing = [...byId.values()].filter(
      (l) =>
        !l.removedAt &&
        !fetchedById.has(l.id) &&
        (l.searchIds?.length ? l.searchIds.some((id) => completeRuns.has(`${l.source}|${id}`)) : completeRuns.size > 0),
    );
    const gone = await mapWithConcurrency(missing, 3, (l) => this.adapter(l).isGone(l.url));
    let disparues = 0;
    for (const [index, listing] of missing.entries()) {
      if (!gone[index]) continue;
      listing.removedAt = now;
      listing.updatedAt = now;
      disparues += 1;
    }

    const all = Array.from(byId.values());
    await this.enrich(all);
    const salesToRefresh = all.filter((listing) => this.needsPublicSaleRefresh(listing, now));
    await mapWithConcurrency(salesToRefresh, 3, (listing) => this.refreshPublicSale(listing));
    const [text, notSame] = await Promise.all([this.textSimilarity(all), this.decisions.notSame()]);
    const fusionnees = await this.save(all, (saved) => this.mergeDuplicates(saved, created, text, notSame));

    return { nouvelles, misesAJour, disparues, fusionnees, total: all.length, ...(failedSources.length ? { failedSources } : {}), ...(shortSources.length ? { shortSources } : {}) };
  }

  /** A public sale is read until it ends: once when first seen, then again from its start date. */
  private needsPublicSaleRefresh(listing: Listing, now: string): boolean {
    if (!listing.isAuction || listing.removedAt || listing.source !== 'immoweb') return false;
    const sale = listing.publicSale;
    if (!sale) return true;
    if (!sale.url || FINAL_SALE_STATUSES.includes(sale.status ?? '')) return false;
    return !sale.startAt || sale.startAt <= now;
  }

  private async refreshPublicSale(listing: Listing): Promise<void> {
    const url = listing.publicSale?.url ?? (await this.immoweb.fetchPublicSaleUrl(listing.url));
    const sale = url ? await this.biddit.fetchSale(url) : null;
    listing.publicSale = { status: null, startAt: null, endAt: null, currentPrice: null, finalPrice: null, ...listing.publicSale, ...sale, url };
  }

  refreshCommutes(): Promise<void> {
    return this.enqueue(async () => {
      const all = await this.store.readAll();
      await this.commute.fill(all);
      await this.save(all, () => undefined);
    });
  }

  /** Fills what sync would add (ad details, nearby transit, commutes) without needing the searches, e.g. after an upgrade. */
  enrichAll(): Promise<{ detailsFilled: number; detailsFailed: number; transit: number }> {
    return this.enqueue(async () => {
      const all = await this.store.readAll();
      const result = await this.enrich(all);
      return this.save(all, () => result);
    });
  }

  private async enrich(all: Listing[]): Promise<{ detailsFilled: number; detailsFailed: number; transit: number }> {
    const { filled, failed } = await this.fillDetails(all);
    const transit = await this.fillTransit(all);
    await this.commute.fill(all).catch((error: Error) => this.logger.warn(`Commutes skipped: ${error.message}`));
    return { detailsFilled: filled, detailsFailed: failed, transit };
  }

  /** Cheap (no network once the stop index is cached), so recomputed for every live listing: coordinates can change. */
  private async fillTransit(all: Listing[]): Promise<number> {
    const live = all.filter((l) => !l.removedAt);
    try {
      for (const listing of live) listing.transit = await this.transit.nearby(listing.latitude, listing.longitude);
      return live.length;
    } catch (error) {
      this.logger.warn(`Transit skipped: ${(error as Error).message}`);
      return 0;
    }
  }

  /**
   * One ad read per listing missing details (or read before charges or the ad's copy were kept); a failed read is
   * retried at the next sync. Each read also refreshes the ad's copy for the listing page.
   */
  private async fillDetails(all: Listing[]): Promise<{ filled: number; failed: number }> {
    const todo = all.filter((l) => !l.removedAt && (!l.detailsFetchedAt || l.chargesText === undefined || !l.snapshotAt));
    const details = await mapWithConcurrency(todo, 3, (l) => this.adapter(l).fetchDetails(l.url, l.price).catch(() => undefined));
    let filled = 0;
    for (const [index, listing] of todo.entries()) {
      const found = details[index];
      if (!found) continue;
      const { snapshot, ...read } = found;
      Object.assign(listing, defined(read));
      if (snapshot) {
        const takenAt = new Date().toISOString();
        await this.ads.write({ id: listing.id, source: listing.source, url: listing.url, ...snapshot, takenAt });
        listing.snapshotAt = takenAt;
      }
      filled += 1;
    }
    if (todo.length) this.logger.log(`Details read for ${filled}/${todo.length} listing(s)`);
    return { filled, failed: todo.length - filled };
  }

  /**
   * A listing new this sync joins the group of a live listing from another site when they're clearly the same
   * property, and takes its status, note and visit flag: you don't triage the same flat twice.
   */
  /**
   * A listing new this sync joins the group of the same flat on another site, when the rules are sure (see
   * merge-match.ts) and no ad of that group proves another flat. Anything less is left for the Doublons page.
   */
  private mergeDuplicates(all: Listing[], created: Set<string>, text: TextSimilarity, notSame: Set<string>): number {
    let merged = 0;
    const groupOf = (groupId: string) => all.filter((m) => m.groupId === groupId);
    for (const listing of all) {
      if (!created.has(listing.id) || listing.groupId !== listing.id) continue;
      const twins = all.filter(
        (other) =>
          other !== listing &&
          !other.removedAt &&
          other.postalCode === listing.postalCode &&
          compareListings(listing, other, text(listing, other)).verdict === 'same' &&
          compareGroups([listing], groupOf(other.groupId), text, notSame)?.conflicts.length === 0,
      );
      // One you already know first, so its choices carry over; else the same flat, new on both sites today.
      const twin = twins.find((other) => !created.has(other.id)) ?? twins[0];
      if (!twin || twin.groupId === listing.groupId) continue;
      listing.groupId = twin.groupId;
      listing.status = twin.status;
      listing.toVisit = twin.toVisit;
      listing.visit = twin.visit ? structuredClone(twin.visit) : twin.visit;
      listing.ownerNote = twin.ownerNote;
      listing.reviewedAt = twin.reviewedAt;
      merged += 1;
    }
    if (merged) this.logger.log(`${merged} listing(s) merged with the same property on another site`);
    return merged;
  }

  async findByStatus(status?: ListingStatus): Promise<Listing[]> {
    const [all, settings] = await Promise.all([this.store.readAll(), this.costs.get()]);
    return groupAndRepresent(all, settings)
      .filter((l) => !l.removedAt)
      .filter((l) => (status ? l.status === status : true))
      .sort((a, b) => (b.updatedAt ?? b.firstSeenAt).localeCompare(a.updatedAt ?? a.firstSeenAt));
  }

  async findRemoved(): Promise<Listing[]> {
    const [all, settings] = await Promise.all([this.store.readAll(), this.costs.get()]);
    return groupAndRepresent(all, settings)
      .filter((l) => !!l.removedAt)
      .sort((a, b) => (b.removedAt ?? '').localeCompare(a.removedAt ?? ''));
  }

  async update(id: string, patch: ListingPatch): Promise<Listing> {
    const settings = await this.costs.get();
    return this.store.update((all) => {
      const groupId = applyPatch(all, id, patch);
      return groupAndRepresent(all, settings).find((l) => l.groupId === groupId)!;
    });
  }

  /** Several patches in one read and one write. */
  updateMany(updates: (ListingPatch & { id: string })[]): Promise<{ id: string; error?: string }[]> {
    return this.store.update((all) =>
      updates.map(({ id, ...patch }) => {
        try {
          applyPatch(all, id, patch);
          return { id };
        } catch (error) {
          return { id, error: (error as Error).message };
        }
      }),
    );
  }

  /** The tracked listing and its full ad, read live from its site. */
  async details(id: string): Promise<{ listing: Listing; ad: Record<string, unknown> | { gone: true } }> {
    const [all, settings] = await Promise.all([this.store.readAll(), this.costs.get()]);
    const groupId = all.find((l) => l.id === id)?.groupId ?? id;
    const listing = groupAndRepresent(all, settings).find((l) => l.groupId === groupId);
    if (!listing) throw new NotFoundException(`Listing ${id} introuvable`);
    return { listing, ad: await this.adapter(listing).fetchRaw(listing.url) };
  }

  /** Everything the listing page shows: the listing as the lists see it, and the copy of each of its ads, live ones first. */
  async page(id: string): Promise<{ listing: Listing; ads: AdSnapshot[] }> {
    const [all, settings] = await Promise.all([this.store.readAll(), this.costs.get()]);
    const groupId = all.find((l) => l.id === id)?.groupId ?? id;
    const listing = groupAndRepresent(all, settings).find((l) => l.groupId === groupId);
    if (!listing) throw new NotFoundException(`Listing ${id} introuvable`);
    const members = [listing, ...(listing.groupHistory ?? [])];
    const ads = await Promise.all(members.map((m) => this.ads.read(m.id)));
    return { listing, ads: ads.filter((ad): ad is AdSnapshot => ad !== null) };
  }

  /** Everything the Doublons page shows. */
  async merges(): Promise<MergesOverview> {
    const [all, settings, notSame] = await Promise.all([this.store.readAll(), this.costs.get(), this.decisions.notSame()]);
    const text = await this.textSimilarity(all);
    const shown = new Map(groupAndRepresent(all, settings).map((l) => [l.groupId, l]));
    const sure: MergePair[] = [];
    const likely: MergePair[] = [];
    for (const [a, b] of candidateGroupPairs(all)) {
      const result = compareGroups(a, b, text, notSame);
      if (!result || result.verdict === 'different') continue;
      const [la, lb] = [shown.get(a[0].groupId)!, shown.get(b[0].groupId)!];
      const pair: MergePair = { a: la, b: lb, verdict: result.verdict, score: result.score, reasons: result.reasons };
      if (result.verdict === 'same') sure.push(pair);
      // Both already in Non (often rooms of a shared house): not worth your time.
      else if ([la, lb].some((l) => !l.removedAt && l.status !== 'non')) likely.push(pair);
    }
    const suspicious = [...new Set(all.map((l) => l.groupId))]
      .map((groupId) => {
        const members = all.filter((l) => l.groupId === groupId);
        return { listing: shown.get(groupId)!, members, conflicts: members.length > 1 ? groupConflicts(members, text) : [] };
      })
      .filter((g) => g.conflicts.length);
    likely.sort((x, y) => y.score - x.score);
    return { sure, likely, suspicious };
  }

  /** You said these two are different flats: never suggested or merged together again. */
  async notSame(aId: string, bId: string): Promise<void> {
    await this.decisions.addNotSame(aId, bId);
  }

  /** Merges every pair the Doublons page marks as sure; returns how many. */
  async mergeSure(): Promise<number> {
    const { sure } = await this.merges();
    let merged = 0;
    for (const pair of sure) {
      try {
        await this.merge(pair.a.id, pair.b.id);
        merged += 1;
      } catch {
        // Already merged through an earlier pair of the same flat.
      }
    }
    return merged;
  }

  /** Text similarity of two ads, from their kept copies (shingles computed once per ad). */
  private async textSimilarity(all: Listing[]): Promise<TextSimilarity> {
    const sets = new Map<string, Set<string>>();
    await Promise.all(all.map(async (l) => sets.set(l.id, shingles(await this.ads.description(l.id).catch(() => null)))));
    return (a, b) => shingleSimilarity(sets.get(a.id) ?? new Set(), sets.get(b.id) ?? new Set());
  }

  async merge(keepId: string, mergeId: string): Promise<Listing> {
    if (keepId === mergeId) throw new Error('Impossible de fusionner une annonce avec elle-même');
    const settings = await this.costs.get();

    return this.store.update((all) => {
      const keep = all.find((l) => l.id === keepId);
      const toMerge = all.find((l) => l.id === mergeId);
      if (!keep || !toMerge) throw new Error('Annonce introuvable');
      if (keep.groupId === toMerge.groupId) throw new Error('Ces annonces sont déjà fusionnées');

      const mergeGroupId = toMerge.groupId;
      for (const member of all) if (member.groupId === mergeGroupId) member.groupId = keep.groupId;
      // One flat, one set of choices: the strongest of the two groups', so a merge never hides an Oui or a visit.
      const members = all.filter((m) => m.groupId === keep.groupId);
      const winner = strongestChoice(members, (l) => !!l.visit && OPEN_STAGES.has(l.visit.stage));
      for (const member of members.filter((m) => !m.removedAt)) {
        member.status = winner.status;
        member.toVisit = winner.toVisit;
        member.visit = winner.visit ? structuredClone(winner.visit) : winner.visit;
        member.ownerNote = winner.ownerNote ?? members.find((m) => m.ownerNote)?.ownerNote ?? null;
        member.reviewedAt = winner.reviewedAt ?? null;
      }
      return groupAndRepresent(all, settings).find((l) => l.groupId === keep.groupId)!;
    });
  }

  unmerge(id: string): Promise<void> {
    return this.store.update((all) => {
      const listing = all.find((l) => l.id === id);
      if (!listing) throw new Error(`Listing ${id} introuvable`);

      const others = all.filter((l) => l !== listing && l.groupId === listing.groupId);
      if (others.length === 0) throw new Error("Cette annonce n'est fusionnée avec aucune autre");

      if (listing.groupId === listing.id) {
        for (const member of others) member.groupId = others[0].id;
      }
      listing.groupId = listing.id;
    });
  }

  private adapter(listing: Listing): SourceAdapter {
    const adapter = this.adapters.get(listing.source);
    if (!adapter) throw new Error(`No adapter for ${listing.source}`);
    return adapter;
  }
}

/** Applies a patch to every live member of the listing's merge group; returns the group id. */
function applyPatch(all: Listing[], id: string, patch: ListingPatch): string {
  const listing = all.find((l) => l.id === id);
  if (!listing) throw new Error(`Listing ${id} introuvable`);
  // The old "to visit" star starts or stops a visit; the visit decides "to visit".
  const visitPatch = patch.visit !== undefined ? patch.visit : patch.toVisit !== undefined ? (patch.toVisit ? {} : null) : undefined;
  const visit = visitPatch === undefined ? undefined : applyVisitPatch(listing.visit, visitPatch, listing, new Date().toISOString());
  const reviewedAt = new Date().toISOString();
  for (const member of all) {
    if (member.groupId !== listing.groupId || member.removedAt) continue;
    if (patch.status !== undefined) member.status = patch.status;
    if (patch.reviewed !== undefined) member.reviewedAt = patch.reviewed ? reviewedAt : null;
    if (visit !== undefined) {
      member.visit = visit && structuredClone(visit);
      member.toVisit = !!visit && OPEN_STAGES.has(visit.stage);
    }
    if (patch.ownerNote !== undefined) member.ownerNote = patch.ownerNote;
  }
  return listing.groupId;
}

// Bookkeeping that belongs to one copy only: never borrowed from another member of the group.
const OWN_FIELDS = new Set<string>(['removedAt', 'updatedAt', 'ownerNote', 'groupHistory', 'detailsFetchedAt', 'trueCost', 'snapshotAt']);

/**
 * One listing per group. The live member seen first represents it (the copy you triaged stays put when the same
 * flat shows up on another site), with gaps filled from the other live members. Without a live member, the one
 * seen last. The others come along as its history.
 */
function groupAndRepresent(all: Listing[], settings: CostSettings): Listing[] {
  const groups = new Map<string, Listing[]>();
  for (const listing of all) {
    const bucket = groups.get(listing.groupId);
    if (bucket) bucket.push(listing);
    else groups.set(listing.groupId, [listing]);
  }

  return [...groups.values()].map((members) => {
    const live = members.filter((m) => !m.removedAt).sort((a, b) => a.firstSeenAt.localeCompare(b.firstSeenAt));
    const representative = live[0] ?? [...members].sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))[0];
    const filled: Listing = { ...representative };
    const record = filled as unknown as Record<string, unknown>;
    for (const other of live.slice(1)) {
      for (const [key, value] of Object.entries(other)) {
        if (!OWN_FIELDS.has(key) && record[key] == null && value != null) record[key] = value;
      }
    }
    const groupHistory = members.filter((m) => m !== representative).sort((a, b) => a.firstSeenAt.localeCompare(b.firstSeenAt));
    filled.trueCost = trueCost(filled, settings, live.filter((m) => m !== representative));
    return groupHistory.length > 0 ? { ...filled, groupHistory } : filled;
  });
}

/** The object without its undefined fields, so spreading it doesn't erase known values (only optional fields can be undefined). */
function defined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}
