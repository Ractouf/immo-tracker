import { BadRequestException, Injectable } from '@nestjs/common';
import { ChecklistService } from '../checklist/checklist.service';
import { CostsService } from '../costs/costs.service';
import { SourcesService } from '../sources/sources.service';
import { ChecklistTemplateItem, CostSettings, Listing, ListingAddress, ListingPatch, ListingStatus, PublicSaleInput } from './listing.type';
import { DestinationsService } from '../destinations/destinations.service';
import { groupAnswers, parseAnswers, withAnswers } from './helpers/answers.helper';
import { ShopsService } from '../shops/shops.service';
import { TransitService } from '../transit/transit.service';
import { ListingsStoreService } from './listings-store.service';
import { trueCost } from './helpers/true-cost.helper';
import { markDifferent, mergeGroups, splitFromGroup } from './helpers/groups.helper';
import { isOtherProperty, suggestMatches } from './merge-match/merge-match';
import { OPEN_STAGES } from '../common/shared/visit-rules.helper';
import { applyVisitPatch } from './helpers/visits.helper';

@Injectable()
export class ListingsService {
  constructor(
    private readonly listingsStoreService: ListingsStoreService,
    private readonly costsService: CostsService,
    private readonly sourcesService: SourcesService,
    private readonly checklistService: ChecklistService,
    private readonly transitService: TransitService,
    private readonly shopsService: ShopsService,
    private readonly destinationsService: DestinationsService,
  ) { }

  async findByStatus(status?: ListingStatus): Promise<Listing[]> {
    const [all, settings] = await Promise.all([this.listingsStoreService.readAll(), this.costsService.get()]);
    return groupAndRepresent(all, settings, this.sourcesService)
      .filter((l) => !l.removedAt)
      .filter((l) => (status ? l.status === status : true))
      .sort((a, b) => (b.updatedAt ?? b.firstSeenAt).localeCompare(a.updatedAt ?? a.firstSeenAt));
  }

  async findRemoved(): Promise<Listing[]> {
    const [all, settings] = await Promise.all([this.listingsStoreService.readAll(), this.costsService.get()]);
    return groupAndRepresent(all, settings, this.sourcesService)
      .filter((l) => !!l.removedAt)
      .sort((a, b) => (b.removedAt ?? '').localeCompare(a.removedAt ?? ''));
  }

  async duplicates(): Promise<{ aId: string; bId: string; score: number; reasons: string[] }[]> {
    const [all, settings] = await Promise.all([this.listingsStoreService.readAll(), this.costsService.get()]);
    const homes = groupAndRepresent(all, settings, this.sourcesService);
    const pairs = new Map<string, { aId: string; bId: string; score: number; reasons: string[] }>();
    for (const home of homes) {
      for (const { listing: other, score, reasons } of suggestMatches(home, homes.filter((h) => isOtherProperty(home, h)))) {
        const key = [home.groupId, other.groupId].sort().join('|');
        if ((pairs.get(key)?.score ?? -1) < score) pairs.set(key, { aId: home.id, bId: other.id, score, reasons });
      }
    }
    return [...pairs.values()].sort((x, y) => y.score - x.score);
  }

  async update(id: string, patch: ListingPatch): Promise<Listing> {
    const [settings, templates] = await Promise.all([this.costsService.get(), this.checklistService.list()]);
    const address = patch.address && (await this.locate(patch.address));
    const sale = patch.publicSale && parsePublicSale(patch.publicSale);
    const { answers, invalid } = parseAnswers(patch.answers);
    if (invalid.length) throw new BadRequestException(`invalid answers: ${invalid.join(', ')}`);
    return this.listingsStoreService.update((all) => {
      const groupId = applyPatch(all, id, patch, templates);
      if (patch.answers !== undefined) for (const member of all) if (member.groupId === groupId) member.answers = { ...answers };
      for (const member of all) {
        if (member.groupId !== groupId || member.removedAt) continue;
        if (address) Object.assign(member, address);
        if (sale) member.publicSale = { url: null, status: null, startAt: null, endAt: null, currentPrice: null, finalPrice: null, ...member.publicSale, ...sale };
      }
      return groupAndRepresent(all, settings, this.sourcesService).find((l) => l.groupId === groupId)!;
    });
  }

  private async locate(address: ListingAddress): Promise<Partial<Listing>> {
    const { street, houseNumber, postalCode, lat, lon } = address;
    if (!street?.trim() || !Number.isFinite(lat) || !Number.isFinite(lon)) throw new BadRequestException('street, lat and lon are required');
    const located = { street: street.trim(), houseNumber: houseNumber || null, ...(postalCode && { postalCode }), latitude: lat, longitude: lon, manualAddress: true } as Listing;
    const [transit, shops] = await Promise.all([
      this.transitService.nearby(lat, lon).catch(() => null),
      this.shopsService.nearby(lat, lon).catch(() => null),
      this.destinationsService.fill([located]).catch(() => 0),
    ]);
    return { ...located, transit, shops };
  }

  async merge(keepId: string, mergeId: string): Promise<Listing> {
    if (keepId === mergeId) throw new Error('Impossible de fusionner une annonce avec elle-même');
    const settings = await this.costsService.get();

    return this.listingsStoreService.update((all) => {
      const keep = all.find((l) => l.id === keepId);
      const toMerge = all.find((l) => l.id === mergeId);
      if (!keep || !toMerge) throw new Error('Annonce introuvable');
      if (keep.groupId === toMerge.groupId) throw new Error('Ces annonces sont déjà fusionnées');

      mergeGroups(all, keep.groupId, toMerge.groupId);
      return groupAndRepresent(all, settings, this.sourcesService).find((l) => l.groupId === keep.groupId)!;
    });
  }

  markDifferent(aId: string, bId: string): Promise<void> {
    return this.listingsStoreService.update((all) => {
      const a = all.find((l) => l.id === aId);
      const b = all.find((l) => l.id === bId);
      if (!a || !b) throw new Error('Annonce introuvable');
      if (a.groupId === b.groupId) throw new Error('Ces annonces sont déjà fusionnées');
      markDifferent(all, a, b);
    });
  }

  unmerge(id: string): Promise<void> {
    return this.listingsStoreService.update((all) => {
      const listing = all.find((l) => l.id === id);
      if (!listing) throw new Error(`Listing ${id} introuvable`);

      if (!all.some((l) => l !== listing && l.groupId === listing.groupId)) throw new Error("Cette annonce n'est fusionnée avec aucune autre");
      splitFromGroup(all, listing);
    });
  }
}

function parsePublicSale(input: PublicSaleInput): PublicSaleInput {
  const sale: PublicSaleInput = {};
  if (input.url !== undefined) {
    if (input.url !== null && !/^https?:\/\/\S+$/.test(input.url.trim())) throw new BadRequestException('url must be an http(s) link');
    sale.url = input.url?.trim() || null;
  }
  for (const key of ['startAt', 'endAt'] as const) {
    if (input[key] === undefined) continue;
    if (input[key] !== null && Number.isNaN(Date.parse(input[key]))) throw new BadRequestException(`${key} must be a date`);
    sale[key] = input[key] && new Date(input[key]).toISOString();
  }
  return sale;
}

function applyPatch(all: Listing[], id: string, patch: ListingPatch, templates: ChecklistTemplateItem[]): string {
  const listing = all.find((l) => l.id === id);
  if (!listing) throw new Error(`Listing ${id} introuvable`);
  const visitPatch = patch.visit !== undefined ? patch.visit : patch.toVisit !== undefined ? (patch.toVisit ? {} : null) : undefined;
  const visit = visitPatch === undefined ? undefined : applyVisitPatch(listing.visit, visitPatch, listing, new Date().toISOString(), templates);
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

const OWN_FIELDS = new Set<string>(['removedAt', 'updatedAt', 'ownerNote', 'groupHistory', 'detailsFetchedAt', 'trueCost', 'answers']);

function groupAndRepresent(all: Listing[], settings: CostSettings, sources: SourcesService): Listing[] {
  const groups = new Map<string, Listing[]>();
  for (const listing of all) {
    const bucket = groups.get(listing.groupId);
    if (bucket) bucket.push(listing);
    else groups.set(listing.groupId, [listing]);
  }

  return [...groups.values()].map((members) => {
    const live = members.filter((m) => !m.removedAt).sort((a, b) => a.firstSeenAt.localeCompare(b.firstSeenAt));
    const representative = live[0] ?? [...members].sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))[0];
    let filled: Listing = { ...representative };
    const record = filled as unknown as Record<string, unknown>;
    for (const other of live.slice(1)) {
      for (const [key, value] of Object.entries(other)) {
        if (!OWN_FIELDS.has(key) && record[key] == null && value != null) record[key] = value;
      }
    }
    filled.updatedAt = live.map((m) => m.updatedAt).filter((d) => d !== null).sort().at(-1) ?? filled.updatedAt;
    const groupHistory = members.filter((m) => m !== representative).sort((a, b) => a.firstSeenAt.localeCompare(b.firstSeenAt));
    const answers = groupAnswers(members);
    filled = withAnswers(filled, answers);
    filled.trueCost = trueCost(filled, settings, live.filter((m) => m !== representative).map((m) => withAnswers(m, answers)), (source) => sources.label(source));
    const sold = members.find((m) => m.removedReason === 'sold');
    if (sold && !filled.removedAt) Object.assign(filled, { removedAt: sold.removedAt, removedReason: sold.removedReason });
    return groupHistory.length > 0 ? { ...filled, groupHistory } : filled;
  });
}

