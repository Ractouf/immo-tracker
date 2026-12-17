import type { ListingCommute } from '../commute/commute.model';
import type { ListingTransit } from '../transit/transit.model';

export type ListingStatus = 'pending' | 'oui' | 'peutetre' | 'non';

/** The sites listings are read from. */
export type ListingSource = 'immoweb' | 'immovlan';
export type ListingTransaction = 'for-sale' | 'for-rent';

export interface ListingPatch {
  status?: ListingStatus;
  toVisit?: boolean;
  ownerNote?: string | null;
  /** null stops tracking the visit. */
  visit?: VisitPatch | null;
  /** You judged it yourself (in the app); false puts it back in the swipe deck. Claude's triage never sets it. */
  reviewed?: boolean;
}

/** Where a flat is in your search: contact, visit, application. */
export type VisitStage = 'a_contacter' | 'contacte' | 'visite_prevue' | 'visite' | 'dossier' | 'accepte' | 'refuse' | 'abandon';

export interface ChecklistItem {
  label: string;
  done: boolean;
  /** What you found, e.g. "raccordement dans la cuisine". */
  note?: string;
}

export interface Visit {
  stage: VisitStage;
  /** Visit date and time, local, "2026-12-21T18:30"; or a day alone. */
  at: string | null;
  checklist: ChecklistItem[];
  notes: string | null;
  /** When each stage was reached. */
  history: { stage: VisitStage; date: string }[];
}

export type VisitPatch = Partial<Pick<Visit, 'stage' | 'at' | 'checklist' | 'notes'>>;

/** What the monthly charges cover, as far as the ad's text says. true = included, false = paid on top, null = the ad doesn't say. */
export interface ChargesCover {
  waterIncluded: boolean | null;
  heatingIncluded: boolean | null;
  electricityIncluded: boolean | null;
  internetIncluded: boolean | null;
  /** The ad's own sentences about charges and meters, to check the reading against. */
  chargesText: string | null;
}

/**
 * What the listing's own ad page adds to the search-result summary, read once per listing
 * (and again when its price changes). null = the ad doesn't say.
 * Values use one vocabulary whatever the site (Immoweb's codes): heatingType GAS | ELECTRIC | FUELOIL | …,
 * kitchenType INSTALLED | HYPER_EQUIPPED | …, buildingCondition AS_NEW | GOOD | TO_RENOVATE | ….
 */
export interface ListingDetails extends ChargesCover {
  transaction: ListingTransaction;
  monthlyCharges: number | null;
  /** Rent or price plus monthly charges; null when the charges are unknown. */
  totalMonthlyCost: number | null;
  isFurnished: boolean | null;
  petsAllowed: boolean | null;
  floor: number | null;
  hasLift: boolean | null;
  heatingType: string | null;
  /** Primary energy use, kWh/m² per year. */
  energyConsumption: number | null;
  kitchenType: string | null;
  bathroomCount: number | null;
  hasCellar: boolean | null;
  hasTerrace: boolean | null;
  terraceSurface: number | null;
  hasGarden: boolean | null;
  gardenSurface: number | null;
  availableImmediately: boolean | null;
  availabilityDate: string | null;
  constructionYear: number | null;
  buildingCondition: string | null;
  detailsFetchedAt: string;
}

/** The prices and habits the true monthly cost is estimated with. Stored in data/cost-settings.json. */
export interface CostSettings {
  gasPricePerKwh: number;
  electricityPricePerKwh: number;
  /** Lights, appliances, cooking: everything but heating. */
  electricityPerMonth: number;
  waterPerMonth: number;
  internetPerMonth: number;
  /** Used when the ad doesn't give its charges. */
  chargesWhenUnknown: number;
  /** Share of the PEB's theoretical energy use you really burn (0.8 = 80 %). */
  usageFactor: number;
  surfaceWhenUnknown: number;
}

export interface CostPart {
  label: string;
  amount: number;
  /** false = from the ad, true = estimated. */
  estimated: boolean;
  /** How an estimate was reached, e.g. "180 kWh/m²/an × 40 m²". */
  basis?: string;
}

/** What renting it really costs per month, computed when listings are read (never stored, so new settings apply at once). */
export interface TrueCost {
  total: number;
  /** The part of the total that is estimated rather than read from the ad. */
  estimated: number;
  parts: CostPart[];
}

/**
 * A copy of the ad as the site showed it, kept in data/ads/<id>.json for the listing's own page. Taken each time
 * the ad is read, and kept when the ad goes offline.
 */
export interface AdSnapshot {
  id: string;
  source: ListingSource;
  url: string;
  title: string;
  description: string;
  /** Photo addresses on the site, largest available. */
  pictures: string[];
  /** Every fact the ad lists, as the site labels them (or spelled out). */
  facts: { label: string; value: string }[];
  takenAt: string;
}

export interface PublicSale {
  url: string | null;
  status: string | null;
  startAt: string | null;
  endAt: string | null;
  currentPrice: number | null;
  finalPrice: number | null;
}

export interface PriceHistoryEntry {
  date: string;
  price: number;
}

export interface Listing extends Partial<ListingDetails> {
  /** `${source}-${sourceId}`, e.g. "immoweb-22051316" or "immovlan-vbe99808". */
  id: string;
  source: ListingSource;
  /** The site's own id for the ad. */
  sourceId: string;
  /** Nearest STIB stops, recomputed at each sync; null without coordinates. */
  transit?: ListingTransit | null;
  /** Travel time to each destination, recomputed at each sync and when destinations change. */
  commute?: ListingCommute[];
  /** Longest public transport / bike commute over all destinations, for filtering. */
  commuteTransitMinutes?: number | null;
  commuteBikeMinutes?: number | null;
  title: string;
  price: number | null;
  priceHistory: PriceHistoryEntry[];
  /** APARTMENT | HOUSE. */
  propertyType: string | null;
  /** Immoweb's subtypes: APARTMENT, FLAT_STUDIO, DUPLEX, PENTHOUSE, GROUND_FLOOR, LOFT, HOUSE, VILLA… */
  subtype: string | null;
  locality: string | null;
  postalCode: string | null;
  street: string | null;
  houseNumber: string | null;
  latitude: number | null;
  longitude: number | null;
  bedroomCount: number | null;
  netHabitableSurface: number | null;
  landSurface: number | null;
  pictureUrl: string | null;
  /** under_option | sold | new. */
  flagMain: string | null;
  agencyName: string | null;
  peb: string | null;
  isAuction?: boolean;
  /** Immoweb public sales only: the Biddit sale's dates and prices, refreshed at sync until it ends. */
  publicSale?: PublicSale;
  url: string;
  firstSeenAt: string;
  lastSeenAt: string;
  updatedAt: string | null;
  status: ListingStatus;
  removedAt: string | null;
  /** Listings of the same property (e.g. on two sites) share a group: the id of one of them. */
  groupId: string;
  groupHistory?: Listing[];
  /** When you last judged it yourself; unset = still in the swipe deck if pending or Peut-être. */
  reviewedAt?: string | null;
  /** Kept in step with `visit`: true while a visit is open. */
  toVisit: boolean;
  visit?: Visit | null;
  /** When the ad's copy (data/ads/<id>.json) was last taken. */
  snapshotAt?: string;
  /** Computed when read, from the cost settings. */
  trueCost?: TrueCost | null;
  ownerNote: string | null;
  searchIds?: string[];
}

/** The fields sync refreshes from a site's search results. Unknown fields are left out, so earlier values stay. */
export type FetchedListing = Pick<Listing, 'id' | 'source' | 'sourceId' | 'title' | 'price' | 'url'> & { transaction: ListingTransaction } & Partial<
  Pick<
    Listing,
    | 'propertyType' | 'subtype' | 'locality' | 'postalCode' | 'street' | 'houseNumber' | 'latitude' | 'longitude' | 'bedroomCount'
    | 'netHabitableSurface' | 'landSurface' | 'pictureUrl' | 'flagMain' | 'agencyName' | 'peb' | 'isAuction'
  >
>;

/** What an ad page gives: the stored details, plus summary fields a site only shows there (address, surface…). */
export type FetchedDetails = ListingDetails &
  Partial<Omit<FetchedListing, 'id' | 'source' | 'sourceId' | 'url'>> & { snapshot?: Pick<AdSnapshot, 'title' | 'description' | 'pictures' | 'facts'> };

/** Two merge groups that may be the same flat, each as its listing (what the lists show). */
export interface MergePair {
  a: Listing;
  b: Listing;
  verdict: 'same' | 'likely';
  score: number;
  reasons: string[];
}

/** A merge group whose ads prove several flats (different floors, boxes, sizes...). */
export interface SuspiciousGroup {
  listing: Listing;
  members: Listing[];
  conflicts: string[];
}

export interface MergesOverview {
  /** Safe to merge (the rules that merge at sync): one click merges them all. */
  sure: MergePair[];
  /** For you to decide, best first. */
  likely: MergePair[];
  suspicious: SuspiciousGroup[];
}

export interface SyncSummary {
  nouvelles: number;
  misesAJour: number;
  disparues: number;
  /** New listings joined to the same property already tracked from another site. */
  fusionnees: number;
  total: number;
  /** Sites whose search failed this time (their listings are kept as they were). */
  failedSources?: ListingSource[];
  /** Sites that returned far fewer ads than usual: their unseen ads were not checked for removal this time. */
  shortSources?: ListingSource[];
}
