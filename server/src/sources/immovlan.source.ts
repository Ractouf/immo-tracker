import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { Agent } from 'https';
import { readChargesCover } from '../listings/charges';
import type { FetchedDetails, FetchedListing, ListingTransaction, RemovedReason } from '../listings/listing.model';
import type { ListingSearch, SearchPropertyType } from '../listings/search.model';
import { mapWithConcurrency } from '../utils/concurrency';
import { BROWSER_USER_AGENT, SearchResult, SourceAdapter, listingId, shortDescription } from './source';

const BASE_URL = 'https://immovlan.be/fr';
const PAGE_SIZE = 20;
const MAX_PAGES = 50;
const CONCURRENCY = 3;
const ATTEMPTS = 5;
const agent = new Agent({ keepAlive: true, family: 4, maxSockets: CONCURRENCY });
const HEADERS = {
  'User-Agent': BROWSER_USER_AGENT,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'fr-BE,fr;q=0.9',
};

const TRANSACTIONS: Record<ListingTransaction, string> = { 'for-rent': 'a-louer', 'for-sale': 'a-vendre' };
const PROPERTY_TYPES: Partial<Record<SearchPropertyType, string>> = {
  apartment: 'appartement',
  house: 'maison',
  'house-and-apartment': 'maison,appartement',
};
const TOWNS: Record<string, string> = {
  '1000': 'bruxelles', '1020': 'laeken', '1030': 'schaerbeek', '1040': 'etterbeek', '1050': 'ixelles', '1060': 'saint-gilles',
  '1070': 'anderlecht', '1080': 'molenbeek-saint-jean', '1081': 'koekelberg', '1082': 'berchem-sainte-agathe', '1083': 'ganshoren',
  '1090': 'jette', '1120': 'neder-over-heembeek', '1130': 'haren', '1140': 'evere', '1150': 'woluwe-saint-pierre', '1160': 'auderghem',
  '1170': 'watermael-boitsfort', '1180': 'uccle', '1190': 'forest', '1200': 'woluwe-saint-lambert', '1210': 'saint-josse-ten-noode',
};
const BRUSSELS = { south: 50.76, north: 50.92, west: 4.24, east: 4.49 };

const HEATING: Record<string, string> = { gaz: 'GAS', mazout: 'FUELOIL', électrique: 'ELECTRIC', electrique: 'ELECTRIC', pellets: 'PELLET', bois: 'WOOD', solaire: 'SOLAR', charbon: 'CARBON' };
const KITCHEN: Record<string, string> = { 'non équipée': 'NOT_INSTALLED', 'semi équipée': 'SEMI_EQUIPPED', 'semi-équipée': 'SEMI_EQUIPPED', équipée: 'INSTALLED', equipée: 'INSTALLED', 'hyper équipée': 'HYPER_EQUIPPED', 'hyper-équipée': 'HYPER_EQUIPPED' };
const CONDITION: Record<string, string> = { neuf: 'AS_NEW', excellent: 'AS_NEW', 'comme neuf': 'AS_NEW', rénové: 'JUST_RENOVATED', 'remis à neuf': 'JUST_RENOVATED', normal: 'GOOD', bon: 'GOOD', 'à rafraîchir': 'TO_BE_DONE_UP', 'à rénover': 'TO_RENOVATE', 'à restaurer': 'TO_RESTORE' };
const APARTMENT_KINDS = new Set(['appartement', 'studio', 'penthouse', 'duplex', 'triplex', 'loft', 'rez-de-chaussee', 'flat', 'kot']);
const SUBTYPES: Record<string, string> = { flat: 'APARTMENT', studio: 'FLAT_STUDIO', duplex: 'DUPLEX', triplex: 'TRIPLEX', penthouse: 'PENTHOUSE', loft: 'LOFT', 'ground floor': 'GROUND_FLOOR', groundfloor: 'GROUND_FLOOR' };

@Injectable()
export class ImmovlanSource implements SourceAdapter {
  readonly source = 'immovlan' as const;
  readonly label = 'Immovlan';
  private readonly logger = new Logger(ImmovlanSource.name);

  async search(search: ListingSearch): Promise<SearchResult> {
    const propertyTypes = PROPERTY_TYPES[search.propertyType];
    const towns = search.postalCodes.filter((code) => TOWNS[code]).map((code) => `${code}-${TOWNS[code]}`);
    const skipped = search.postalCodes.filter((code) => !TOWNS[code]);
    if (!propertyTypes || !towns.length) {
      this.logger.warn(`[${search.id}] nothing Immovlan can search (type ${search.propertyType}, postal codes ${search.postalCodes.join(',')})`);
      return { listings: [], complete: false };
    }
    if (skipped.length) this.logger.warn(`[${search.id}] postal codes Immovlan can't filter on, skipped: ${skipped.join(', ')}`);

    const params: Record<string, string> = { transactiontypes: TRANSACTIONS[search.transaction], propertytypes: propertyTypes, towns: towns.join(',') };
    if (search.minPrice !== null) params.minprice = String(search.minPrice);
    if (search.maxPrice !== null) params.maxprice = String(search.maxPrice);
    if (search.minBedroomCount !== null) params.minbedrooms = String(search.minBedroomCount);

    const pageUrl = (page: number) => `${BASE_URL}/immobilier?${new URLSearchParams({ ...params, page: String(page) })}`;
    const listings = new Map<string, FetchedListing>();
    let complete = skipped.length === 0;
    let failed = false;
    const readPage = async (page: number): Promise<string | null> => {
      try {
        return (await this.get(pageUrl(page))) ?? '';
      } catch (error) {
        this.logger.warn(`[${search.id}] page ${page} failed: ${(error as Error).message}`);
        failed = true;
        return null;
      }
    };

    const first = await readPage(1);
    const total = Number(text(first?.match(/v3-search-result-count">\s*([\d\s .]+)/)?.[1]).replace(/\D/g, '')) || 0;
    const pageCount = Math.min(MAX_PAGES, Math.ceil(total / PAGE_SIZE));
    const rest = first === null ? [] : await mapWithConcurrency(Array.from({ length: Math.max(0, pageCount - 1) }, (_, i) => i + 2), CONCURRENCY, readPage);
    for (const html of [first, ...rest]) {
      for (const card of html ? parseCards(html, search.transaction) : []) listings.set(card.id, card);
    }
    if (failed || listings.size < total) complete = false;
    this.logger.log(`[${search.id}] Immovlan: ${listings.size}/${total}${complete ? '' : ' (incomplete, removals skipped)'}`);
    return { listings: [...listings.values()], complete, failed };
  }

  async fetchDetails(url: string, price: number | null): Promise<FetchedDetails | null> {
    const page = await this.fetchListingPage(url);
    return page && toDetails(page, price);
  }

  async isGone(url: string): Promise<RemovedReason | null> {
    try {
      return (await this.fetchListingPage(url)) === null ? 'offline' : null;
    } catch {
      return null;
    }
  }

  private async fetchListingPage(url: string): Promise<ListingPage | null> {
    const html = await this.get(url, true);
    if (html === null) return null;
    const json = html.match(/<script type="application\/ld(?:\+|&#x2B;)json">(\{.*?\})<\/script>/gs) ?? [];
    let listing: any = null;
    for (const block of json) {
      const parsed = JSON.parse(block.replace(/^<script[^>]*>|<\/script>$/g, ''));
      listing = (parsed['@graph'] ?? [parsed]).find((node: any) => node['@type'] === 'RealEstateListing') ?? listing;
    }
    if (!listing) return null;
    const facts = new Map<string, string>();
    for (const [, label, value] of html.matchAll(/v3-detail-grid-label">\s*(.*?)\s*<\/span>\s*<span class="v3-detail-grid-value">\s*(.*?)\s*<\/span>/gs)) {
      facts.set(text(label), text(value));
    }
    return { listing, property: listing.mainEntity ?? {}, facts };
  }

  private async get(url: string, allowGone = false): Promise<string | null> {
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await axios.get<string>(url, {
          headers: HEADERS,
          httpsAgent: agent,
          timeout: 10_000,
          responseType: 'text',
          validateStatus: () => true,
        });
        const finalUrl: string = response.request?.res?.responseUrl ?? url;
        if (allowGone && (response.status === 404 || response.status === 410 || (url.includes('/detail/') && !finalUrl.includes('/detail/')))) return null;
        if (response.status >= 400) throw new Error(`Immovlan answered ${response.status}`);
        return response.data;
      } catch (error) {
        if (attempt >= ATTEMPTS - 1) throw error;
      }
    }
  }
}

interface ListingPage {
  listing: any;
  property: any;
  facts: Map<string, string>;
}

function parseCards(html: string, transaction: ListingTransaction): FetchedListing[] {
  const cards: FetchedListing[] = [];
  for (const chunk of html.split('<article').slice(1)) {
    const url = chunk.match(/data-url="(https:\/\/immovlan\.be\/fr\/detail\/[^"]+)"/)?.[1];
    if (!url) continue;
    const sourceId = url.split('/').pop()!.toLowerCase();
    const kind = url.split('/')[5];
    const peb = chunk.match(/v3-epc-watermark [A-Za-z]*?([A-G][+]*)"/)?.[1] ?? null;
    cards.push({
      id: listingId('immovlan', sourceId),
      source: 'immovlan',
      sourceId,
      title: text(chunk.match(/v3-search-card-title[^>]*>\s*<a[^>]*>(.*?)<\/a>/s)?.[1]) || 'Sans titre',
      price: euros(text(chunk.match(/v3-search-card-price">(.*?)<\/span>/s)?.[1])),
      transaction,
      url,
      propertyType: APARTMENT_KINDS.has(kind) ? 'APARTMENT' : 'HOUSE',
      postalCode: text(chunk.match(/itemprop="postalCode">(.*?)<\/span>/)?.[1]) || undefined,
      locality: text(chunk.match(/itemprop="addressLocality">(.*?)<\/span>/)?.[1]) || undefined,
      pictureUrl: chunk.match(/data-src="(https:\/\/api-image\.immovlan\.be[^"]+)"/)?.[1],
      flagMain: chunk.includes('v3-search-card-ribbon-option') ? 'under_option' : null,
      peb: peb ?? undefined,
    });
  }
  return cards;
}

function toDetails({ listing, property: p, facts }: ListingPage, price: number | null): FetchedDetails {
  const fact = (label: string) => {
    const value = facts.get(label);
    return value && !/^non sp[ée]cifi[ée]e?$/i.test(value) && value !== '-' ? value : null;
  };
  const yesNo = (label: string) => (fact(label) === 'Oui' ? true : fact(label) === 'Non' ? false : null);
  const charges = euros(fact('Frais mensuels') ?? fact('Charges'));
  const transaction: ListingTransaction = String(listing.offers?.businessFunction ?? '').includes('LeaseOut') ? 'for-rent' : 'for-sale';
  const availability = fact('Disponibilité du bien') ?? '';
  const availableOn = availability.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  const kitchen = KITCHEN[(fact('Équipement de la cuisine') ?? '').toLowerCase()] ?? null;
  const american = (fact('Type de cuisine') ?? '').toLowerCase().startsWith('am');
  const extra = (id: string) => (p.additionalProperty ?? []).find((x: any) => x.propertyID === id)?.value;
  const [street, houseNumber] = splitStreet(p.address?.streetAddress);
  const terrace = numberIn(fact('Surface de la terrasse'));
  const garden = numberIn(fact('Surface du jardin'));
  const pets = Object.entries(Object.fromEntries(facts)).find(([label]) => label.startsWith('Animaux'))?.[1];

  return {
    transaction,
    description: shortDescription(listing.description),
    monthlyCharges: charges,
    totalMonthlyCost: transaction === 'for-rent' && price !== null && charges !== null ? price + charges : null,
    ...readChargesCover(listing.description),
    isFurnished: yesNo('Meublé'),
    petsAllowed: pets === 'Oui' ? true : pets === 'Non' ? false : null,
    floor: numberIn(fact("Étage de l'appartement")),
    hasLift: yesNo('Ascenseur'),
    heatingType: HEATING[(fact('Type de chauffage') ?? '').toLowerCase()] ?? fact('Type de chauffage'),
    energyConsumption: numberIn(fact("Conso. spécifique d'énergie primaire")) ?? (typeof extra('epcSpecificEnergyConsumption') === 'number' ? extra('epcSpecificEnergyConsumption') : null),
    kitchenType: kitchen && american && !kitchen.startsWith('NOT') ? `USA_${kitchen}` : kitchen,
    bathroomCount: numberIn(fact('Nombre de salles de bain')) ?? (typeof p.numberOfBathroomsTotal === 'number' ? p.numberOfBathroomsTotal : null),
    hasCellar: yesNo('Cave(s)'),
    hasTerrace: yesNo('Terrasse aménagée') ?? (terrace ? true : null),
    terraceSurface: terrace,
    hasGarden: yesNo('Jardin') ?? (garden ? true : null),
    gardenSurface: garden,
    availableImmediately: availability.startsWith('Imm') ? true : availableOn ? false : null,
    availabilityDate: availableOn ? `${availableOn[3]}-${availableOn[2]}-${availableOn[1]}` : null,
    constructionYear: numberIn(fact('Année de construction')),
    buildingCondition: CONDITION[(fact('Etat du bien') ?? '').toLowerCase()] ?? fact('Etat du bien'),
    detailsFetchedAt: new Date().toISOString(),
    street,
    houseNumber,
    postalCode: p.address?.postalCode ?? undefined,
    locality: p.address?.addressLocality ?? undefined,
    ...position(p.geo),
    netHabitableSurface: typeof p.floorSize?.value === 'number' ? p.floorSize.value : (numberIn(fact('Surface habitable')) ?? undefined),
    bedroomCount: typeof p.numberOfBedrooms === 'number' ? p.numberOfBedrooms : (numberIn(fact('Nombre de chambres à coucher')) ?? undefined),
    subtype: SUBTYPES[String(extra('propertySubType') ?? '').toLowerCase()] ?? undefined,
    agencyName: listing.offers?.offeredBy?.name ?? undefined,
    peb: typeof extra('energyPerformanceCertificate') === 'string' ? extra('energyPerformanceCertificate') : undefined,
  };
}

function position(geo: any): Pick<FetchedDetails, 'latitude' | 'longitude'> {
  if (typeof geo?.latitude !== 'number' || typeof geo?.longitude !== 'number') return {};
  const { latitude, longitude } = geo;
  const inBrussels = latitude > BRUSSELS.south && latitude < BRUSSELS.north && longitude > BRUSSELS.west && longitude < BRUSSELS.east;
  return inBrussels ? { latitude, longitude } : { latitude: null, longitude: null };
}

function splitStreet(address: unknown): [string | null, string | null] {
  const trimmed = typeof address === 'string' ? address.trim() : '';
  if (!trimmed || trimmed === '-') return [null, null];
  const tokens = trimmed.split(/\s+/);
  const boxWord = /^(bte|boite|boîte|bus|box|b)\.?$/i;
  const start = tokens.findIndex((token, i) => i > 0 && /^\d/.test(token) && tokens.slice(i + 1).every((t) => /\d/.test(t) || boxWord.test(t)));
  return start === -1 ? [trimmed, null] : [tokens.slice(0, start).join(' '), tokens.slice(start).join(' ')];
}

function text(fragment: string | undefined): string {
  return (fragment ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function euros(value: string | null | undefined): number | null {
  const digits = (value ?? '').replace(/[^\d]/g, '');
  return digits ? Number(digits) : null;
}

function numberIn(value: string | null | undefined): number | null {
  const match = (value ?? '').replace(/[\s ]/g, '').match(/\d+(?:[.,]\d+)?/);
  return match ? Number(match[0].replace(',', '.')) : null;
}
