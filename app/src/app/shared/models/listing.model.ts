export type ListingStatus = 'pending' | 'oui' | 'peutetre' | 'non';

/** Mirror of the server's ListingDetails: read from the listing's own ad page, on any site. null = the ad doesn't say. */
export interface ListingDetails {
  transaction: 'for-sale' | 'for-rent';
  monthlyCharges: number | null;
  /** Rent plus monthly charges; null when the charges are unknown. */
  totalMonthlyCost: number | null;
  /** What the charges cover, read from the ad's text: true = included, false = paid on top, null = not said. */
  waterIncluded: boolean | null;
  heatingIncluded: boolean | null;
  electricityIncluded: boolean | null;
  internetIncluded: boolean | null;
  /** The ad's own sentences about charges. */
  chargesText: string | null;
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

/** Mirror of the server's transit model: nearest STIB stops, from STIB's open data. */
export interface TransitLine {
  ref: string;
  color: string | null;
  textColor: string | null;
}

export interface NearbyStop {
  name: string;
  meters: number;
  walkMinutes: number;
  lines: TransitLine[];
}

export interface ListingTransit {
  metro: NearbyStop | null;
  tram: NearbyStop | null;
  bus: NearbyStop | null;
  nearestWalkMinutes: number | null;
  source: string;
}

/** A place commute times are computed to (work, school…). */
export interface Destination {
  id: string;
  label: string;
  address: string;
  lat: number;
  lon: number;
}

export interface ListingCommute {
  destinationId: string;
  label: string;
  /** STIB public transport leaving around 8:00 on a weekday; null if over 2 hours. */
  transitMinutes: number | null;
  transitLines: string[];
  bikeMinutes: number | null;
}

/** Mirror of the server's visit model: where a flat is in your search. */
export type VisitStage = 'a_contacter' | 'contacte' | 'visite_prevue' | 'visite' | 'dossier' | 'accepte' | 'refuse' | 'abandon';

export interface ChecklistItem {
  label: string;
  done: boolean;
  note?: string;
}

export interface Visit {
  stage: VisitStage;
  /** Local date-time "2026-12-21T18:30", or a day alone. */
  at: string | null;
  checklist: ChecklistItem[];
  notes: string | null;
  history: { stage: VisitStage; date: string }[];
}

export type VisitPatch = Partial<Pick<Visit, 'stage' | 'at' | 'checklist' | 'notes'>>;

/** Mirror of the server's cost model: rent, charges and estimated bills per month. */
export interface CostPart {
  label: string;
  amount: number;
  estimated: boolean;
  basis?: string;
}

export interface TrueCost {
  total: number;
  estimated: number;
  parts: CostPart[];
}

export interface CostSettings {
  gasPricePerKwh: number;
  electricityPricePerKwh: number;
  electricityPerMonth: number;
  waterPerMonth: number;
  internetPerMonth: number;
  chargesWhenUnknown: number;
  usageFactor: number;
  surfaceWhenUnknown: number;
}

/** Mirror of the server's AdSnapshot: the copy of an ad kept for the listing page. */
export interface AdSnapshot {
  id: string;
  source: ListingSource;
  url: string;
  title: string;
  description: string;
  pictures: string[];
  facts: { label: string; value: string }[];
  takenAt: string;
}

/** Mirror of the server's MergePair: two merge groups that may be the same flat. */
export interface MergePair {
  a: Listing;
  b: Listing;
  verdict: 'same' | 'likely';
  score: number;
  reasons: string[];
}

export interface SuspiciousGroup {
  listing: Listing;
  members: Listing[];
  conflicts: string[];
}

export interface MergesOverview {
  sure: MergePair[];
  likely: MergePair[];
  suspicious: SuspiciousGroup[];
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

/** The sites listings are read from. */
export type ListingSource = 'immoweb' | 'immovlan';

export const SOURCE_LABELS: Record<ListingSource, string> = { immoweb: 'Immoweb', immovlan: 'Immovlan' };

export interface Listing extends Partial<ListingDetails> {
  /** `${source}-${sourceId}`, e.g. "immoweb-22051316". */
  id: string;
  source: ListingSource;
  sourceId: string;
  transit?: ListingTransit | null;
  commute?: ListingCommute[];
  /** Longest commute over all destinations. */
  commuteTransitMinutes?: number | null;
  commuteBikeMinutes?: number | null;
  title: string;
  price: number | null;
  priceHistory: PriceHistoryEntry[];
  propertyType: string | null;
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
  flagMain: string | null;
  agencyName: string | null;
  peb: string | null;
  isAuction?: boolean;
  publicSale?: PublicSale;
  url: string;
  firstSeenAt: string;
  lastSeenAt: string;
  updatedAt: string | null;
  status: ListingStatus;
  removedAt: string | null;
  /** Listings of the same property (e.g. on two sites) share a group. */
  groupId: string;
  groupHistory?: Listing[];
  toVisit: boolean;
  /** When you last judged it yourself in the app; unset keeps it in the Découvrir deck. */
  reviewedAt?: string | null;
  visit?: Visit | null;
  /** Computed by the server from the cost settings; null for sales. */
  trueCost?: TrueCost | null;
  ownerNote: string | null;
  searchIds?: string[];
  agencyNames?: string[];
  suggestionCount?: number;
  bestSuggestionScore?: number;
}

export interface SyncSummary {
  nouvelles: number;
  misesAJour: number;
  disparues: number;
  fusionnees: number;
  failedSources?: ListingSource[];
  shortSources?: ListingSource[];
  total: number;
}

export interface MunicipalityCount {
  locality: string;
  count: number;
}

export interface AgencyStats {
  agencyName: string;
  total: number;
  active: number;
  pending: number;
  oui: number;
  peutetre: number;
  non: number;
  soldCount: number;
  removedCount: number;
  avgPrice: number | null;
  municipalities: MunicipalityCount[];
}
