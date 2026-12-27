export type ListingStatus = 'pending' | 'oui' | 'peutetre' | 'non';

export interface ListingDetails {
  transaction: 'for-sale' | 'for-rent';
  description?: string | null;
  monthlyCharges: number | null;
  totalMonthlyCost: number | null;
  waterIncluded: boolean | null;
  heatingIncluded: boolean | null;
  electricityIncluded: boolean | null;
  internetIncluded: boolean | null;
  chargesText: string | null;
  isFurnished: boolean | null;
  petsAllowed: boolean | null;
  floor: number | null;
  hasLift: boolean | null;
  heatingType: string | null;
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
  lat?: number;
  lon?: number;
}

export interface ListingTransit {
  metro: NearbyStop | null;
  tram: NearbyStop | null;
  bus: NearbyStop | null;
  nearestWalkMinutes: number | null;
  source: string;
}

export interface NearbyShop {
  name: string;
  brand?: string;
  meters: number;
  walkMinutes: number;
  lat: number;
  lon: number;
}

export interface ListingShops {
  supermarkets: NearbyShop[];
  bakery: NearbyShop | null;
  butcher: NearbyShop | null;
}

export type CommuteMode = 'transit' | 'bike' | 'car';

export interface Destination {
  id: string;
  label: string;
  address: string;
  lat: number;
  lon: number;
  preferred?: CommuteMode[];
}

export interface JourneyLeg {
  ref: string | null;
  color: string | null;
  points: [number, number][];
}

export interface TransitJourney {
  minutes: number;
  lines: string[];
  legs: JourneyLeg[];
}

export interface ListingAddress {
  street: string;
  houseNumber: string | null;
  postalCode: string | null;
  lat: number;
  lon: number;
}

export interface ListingCommute {
  destinationId: string;
  label: string;
  transitMinutes: number | null;
  transitLines: string[];
  bikeMinutes: number | null;
  carMinutes: number | null;
  route?: string;
}

export type VisitStage = 'a_contacter' | 'contacte' | 'dossier' | 'accepte' | 'refuse' | 'abandon';

export interface ChecklistItem {
  label: string;
  done: boolean;
  templateId?: string;
}

export interface ChecklistTemplateItem {
  id: string;
  label: string;
  transaction: ListingDetails['transaction'] | 'all';
  kind: 'house' | 'apartment' | 'all';
}

export interface ListingAnswers {
  monthlyCharges?: number;
  waterIncluded?: boolean;
  heatingIncluded?: boolean;
  electricityIncluded?: boolean;
  internetIncluded?: boolean;
  netHabitableSurface?: number;
  peb?: string;
  heatingType?: string;
  floor?: number;
  hasLift?: boolean;
  availabilityDate?: string;
  hasLaundry?: boolean;
}

export interface ContactProfile {
  name: string;
  phone: string;
  situation: string;
  availability: string;
}

export interface Appointment {
  id: string;
  at: string | null;
  notes: string | null;
}

export interface Visit {
  stage: VisitStage;
  checklist: ChecklistItem[];
  appointments: Appointment[];
  history: { stage: VisitStage; date: string }[];
}

export type VisitPatch = Partial<Pick<Visit, 'stage' | 'checklist' | 'appointments'>>;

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

export type PublicSaleInput = Partial<Pick<PublicSale, 'url' | 'startAt' | 'endAt'>>;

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

export type ListingSource = string;

export interface Listing extends Partial<ListingDetails> {
  id: string;
  source: ListingSource;
  sourceId: string;
  transit?: ListingTransit | null;
  shops?: ListingShops | null;
  commute?: ListingCommute[];
  commuteTransitMinutes?: number | null;
  commuteBikeMinutes?: number | null;
  commuteCarMinutes?: number | null;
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
  groupId: string;
  groupHistory?: Listing[];
  splitFrom?: string[];
  toVisit: boolean;
  answers?: ListingAnswers;
  reviewedAt?: string | null;
  visit?: Visit | null;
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
