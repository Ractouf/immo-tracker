import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { readChargesCover } from '../listings/charges';
import { immowebFacts } from './immoweb-facts';
import type { FetchedDetails, FetchedListing, ListingTransaction } from '../listings/listing.model';
import type { ListingSearch } from '../listings/search.model';
import { mapWithConcurrency } from '../utils/concurrency';
import { SearchResult, SourceAdapter, bool, listingId, num, str } from './source';

const SEARCH_URL = 'https://www.immoweb.be/en/search-results';
const MAX_PAGES = 50;
const PAGE_CONCURRENCY = 3;

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const MAX_DESCRIPTION = 4000;
const DETAIL_KEYS_DROPPED = new Set(['alternativeDescriptions', 'media', 'customers', 'cluster', 'statistics', 'cloudId', 'premiumProjectPage', 'unitGroupings', 'displayFlags', 'isBookmarked', 'hasSectionsArray', 'certificateLogoUrl']);

function prune(value: unknown): unknown {
  if (Array.isArray(value)) {
    const items = value.map(prune).filter((v) => v !== undefined);
    return items.length ? items : undefined;
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value)
      .filter(([key]) => !DETAIL_KEYS_DROPPED.has(key))
      .map(([key, v]) => [key, prune(v)] as const)
      .filter(([, v]) => v !== undefined);
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  return value === null || value === false || value === '' ? undefined : value;
}

const GONE = Symbol('gone');

function toListingDetails(c: any, price: number | null): FetchedDetails {
  const p = c.property ?? {};
  const t = c.transaction ?? {};
  const rental = t.rental ?? {};
  const charges = num(rental.monthlyRentalCosts ?? p.monthlyCosts);
  const smallPets = bool(rental.areSmallPetsAllowed);
  const bigPets = bool(rental.areBigPetsAllowed);
  return {
    transaction: t.type === 'FOR_RENT' ? 'for-rent' : 'for-sale',
    monthlyCharges: charges,
    totalMonthlyCost: t.type === 'FOR_RENT' && price !== null && charges !== null ? price + charges : null,
    ...readChargesCover(p.description),
    isFurnished: bool(rental.isFurnished),
    petsAllowed: smallPets || bigPets ? true : smallPets === false && bigPets === false ? false : null,
    floor: num(p.location?.floor),
    hasLift: bool(p.hasLift),
    heatingType: str(p.energy?.heatingType),
    energyConsumption: num(t.certificates?.primaryEnergyConsumptionPerSqm),
    kitchenType: str(p.kitchen?.type),
    bathroomCount: num(p.bathroomCount),
    hasCellar: bool(p.hasBasement),
    hasTerrace: bool(p.hasTerrace),
    terraceSurface: num(p.terraceSurface),
    hasGarden: bool(p.hasGarden),
    gardenSurface: num(p.gardenSurface),
    availableImmediately: t.availabilityPeriodType ? t.availabilityPeriodType === 'IMMEDIATELY' : null,
    availabilityDate: str(t.availabilityDate)?.slice(0, 10) ?? null,
    constructionYear: num(p.building?.constructionYear),
    buildingCondition: str(p.building?.condition),
    detailsFetchedAt: new Date().toISOString(),
    snapshot: {
      title: str(p.title) ?? '',
      description: str(p.description) ?? '',
      pictures: (c.media?.pictures ?? []).map((pic: any) => str(pic.largeUrl) ?? str(pic.extralargeUrl) ?? str(pic.mediumUrl)).filter(Boolean),
      facts: immowebFacts(c),
    },
  };
}

@Injectable()
export class ImmowebSource implements SourceAdapter {
  readonly source = 'immoweb' as const;
  private readonly logger = new Logger(ImmowebSource.name);

  async search(search: ListingSearch): Promise<SearchResult> {
    const url = `${SEARCH_URL}/${search.propertyType}/${search.transaction}`;
    const params: Record<string, string> = {
      countries: 'BE',
      priceType: search.transaction === 'for-rent' ? 'MONTHLY_RENTAL_PRICE' : 'PRICE',
      postalCodes: search.postalCodes.map((code) => `BE-${code}`).join(','),
      orderBy: 'newest',
    };
    if (search.minPrice !== null) params.minPrice = String(search.minPrice);
    if (search.maxPrice !== null) params.maxPrice = String(search.maxPrice);
    if (search.minBedroomCount !== null) params.minBedroomCount = String(search.minBedroomCount);

    const first = await this.fetchPage(url, params, 1);
    if (first.results.length === 0) {
      this.logger.warn(`[${search.id}] no results (totalItems=${first.totalItems}) for ${url}?${new URLSearchParams(params)}`);
      return { listings: [], complete: first.totalItems === 0 };
    }

    const pageCount = Math.min(MAX_PAGES, Math.ceil(first.totalItems / first.results.length));
    const otherPages = Array.from({ length: pageCount - 1 }, (_, index) => index + 2);
    const rest = await mapWithConcurrency(otherPages, PAGE_CONCURRENCY, (page) => this.fetchPage(url, params, page));
    const results = [first, ...rest].flatMap((page) => page.results);
    const complete = new Set(results.map((raw) => raw.id)).size >= first.totalItems;
    const listings = results.filter((raw) => !raw?.transaction?.sale?.lifeAnnuity).map((raw) => this.mapListing(raw));

    this.logger.log(`[${search.id}] ${pageCount} page(s): ${listings.length}/${first.totalItems}${complete ? '' : ' (incomplete, removals skipped)'}`);
    return { listings, complete };
  }

  async isGone(url: string): Promise<boolean> {
    try {
      const response = await axios.get<string>(url, { headers: { 'User-Agent': USER_AGENT }, timeout: 15000, responseType: 'text', validateStatus: () => true });
      return response.status === 404 || response.status === 410 || response.data.includes('"isSoldOrRented":true');
    } catch {
      return false;
    }
  }

  /** The full ad for reading (description included), with nulls, false flags and bulky media/stats dropped. */
  async fetchRaw(url: string): Promise<Record<string, unknown> | { gone: true }> {
    const classified = await this.fetchClassified(url);
    if (classified === GONE) return { gone: true };
    const description: unknown = classified.property?.description;
    if (typeof description === 'string' && description.length > MAX_DESCRIPTION) {
      classified.property.description = `${description.slice(0, MAX_DESCRIPTION)}…`;
    }
    return prune(classified) as Record<string, unknown>;
  }

  /** The ad fields stored on the listing, or null when the listing is gone from Immoweb. */
  async fetchDetails(url: string, price: number | null): Promise<FetchedDetails | null> {
    const classified = await this.fetchClassified(url);
    return classified === GONE ? null : toListingDetails(classified, price);
  }

  /**
   * The listing's own page embeds the full ad as `window.classified = {...};`.
   * JSON never contains `;` outside strings nor a raw newline inside them, so `};\n` ends the object.
   */
  /** The Biddit page of a public sale, linked from the ad as its venue. */
  async fetchPublicSaleUrl(url: string): Promise<string | null> {
    try {
      const response = await axios.get<string>(url, { headers: { 'User-Agent': USER_AGENT }, timeout: 15000, responseType: 'text' });
      return response.data.match(/"venue":"(https?:[^"]+)"/)?.[1].replaceAll('\\/', '/') ?? null;
    } catch {
      return null;
    }
  }

  private async fetchClassified(url: string): Promise<any> {
    const response = await axios.get<string>(url, { headers: { 'User-Agent': USER_AGENT }, timeout: 15000, responseType: 'text', validateStatus: () => true });
    if (response.status === 404 || response.status === 410) return GONE;
    if (response.status >= 400) throw new Error(`Immoweb answered ${response.status} for ${url}`);
    const match = response.data.match(/window\.classified = (\{.*?\});\s*\n/s);
    if (!match) throw new Error(`No listing data found on ${url}`);
    return JSON.parse(match[1]);
  }

  private async fetchPage(url: string, params: Record<string, string>, page: number): Promise<{ totalItems: number; results: any[] }> {
    const response = await axios.get(url, {
      params: { ...params, page },
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      timeout: 15000,
    });
    return { totalItems: response.data.totalItems ?? 0, results: response.data.results ?? [] };
  }

  private mapListing(raw: any): FetchedListing {
    const price = raw?.transaction?.sale?.price ?? raw?.transaction?.rental?.monthlyRentalPrice ?? raw?.price?.mainValue ?? null;
    const transaction: ListingTransaction = raw?.transaction?.type === 'FOR_RENT' ? 'for-rent' : 'for-sale';

    return {
      id: listingId('immoweb', raw.id),
      source: 'immoweb',
      sourceId: String(raw.id),
      title: raw?.property?.title ?? 'Sans titre',
      price,
      propertyType: raw?.property?.type ?? null,
      subtype: raw?.property?.subtype ?? null,
      locality: raw?.property?.location?.locality ?? null,
      postalCode: raw?.property?.location?.postalCode ?? null,
      street: raw?.property?.location?.street ?? null,
      houseNumber: raw?.property?.location?.number ?? null,
      latitude: raw?.property?.location?.latitude ?? null,
      longitude: raw?.property?.location?.longitude ?? null,
      bedroomCount: raw?.property?.bedroomCount ?? null,
      netHabitableSurface: raw?.property?.netHabitableSurface ?? null,
      landSurface: raw?.property?.landSurface ?? null,
      pictureUrl: raw?.media?.pictures?.[0]?.mediumUrl ?? null,
      flagMain: raw?.flags?.main ?? null,
      agencyName: raw?.customerName ?? null,
      peb: raw?.transaction?.certificate ?? null,
      isAuction: !!raw?.transaction?.sale?.publicSale,
      transaction,
      url: `https://www.immoweb.be/fr/annonce/${raw?.property?.type === 'APARTMENT' ? 'appartement' : 'maison'}/${transaction === 'for-rent' ? 'a-louer' : 'a-vendre'}/x/x/${raw.id}`,
    };
  }
}
