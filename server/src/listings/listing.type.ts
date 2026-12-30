import type { QuestionCondition } from '../common/shared/listing-fields.helper';
import type { VisitStage } from '../common/shared/visit-rules.helper';
import type { ListingCommute } from '../destinations/destination.type';
import type { ListingSource } from '../sources/sources.service';
import type { ListingShops } from '../shops/shop.type';
import type { ListingTransit } from '../transit/transit.type';

export type { VisitStage };

export const LISTING_STATUSES = ['pending', 'oui', 'peutetre', 'non'] as const;

export type ListingStatus = (typeof LISTING_STATUSES)[number];

export type { ListingSource };
export const LISTING_TRANSACTIONS = ['for-sale', 'for-rent'] as const;

export type ListingTransaction = (typeof LISTING_TRANSACTIONS)[number];
export type RemovedReason = 'sold' | 'offline';

export interface ListingPatch {
  status?: ListingStatus;
  toVisit?: boolean;
  ownerNote?: string | null;
  visit?: VisitPatch | null;
  reviewed?: boolean;
  address?: ListingAddress;
  publicSale?: PublicSaleInput;
  answers?: ListingAnswers;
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
  isFurnished?: boolean;
  hasTerrace?: boolean;
  hasGarden?: boolean;
  hasCellar?: boolean;
}

export type PublicSaleInput = Partial<Pick<PublicSale, 'url' | 'startAt' | 'endAt'>>;

export interface ListingAddress {
  street: string;
  houseNumber: string | null;
  postalCode: string | null;
  lat: number;
  lon: number;
}


export interface ChecklistItem {
  label: string;
  done: boolean;
  templateId?: string;
}

export interface ChecklistTemplateItem {
  id: string;
  label: string;
  transaction: ListingTransaction | 'all';
  kind: 'house' | 'apartment' | 'all';
  missing?: QuestionCondition;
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

export interface ChargesCover {
  waterIncluded: boolean | null;
  heatingIncluded: boolean | null;
  electricityIncluded: boolean | null;
  internetIncluded: boolean | null;
  chargesText: string | null;
}

export interface ListingDetails extends ChargesCover {
  transaction: ListingTransaction;
  description: string | null;
  monthlyCharges: number | null;
  totalMonthlyCost: number | null;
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
  removedReason?: RemovedReason;
  groupId: string;
  splitFrom?: string[];
  groupHistory?: Listing[];
  reviewedAt?: string | null;
  toVisit: boolean;
  visit?: Visit | null;
  trueCost?: TrueCost | null;
  ownerNote: string | null;
  manualAddress?: boolean;
  answers?: ListingAnswers;
  searchIds?: string[];
}

export type FetchedListing = Pick<Listing, 'id' | 'source' | 'sourceId' | 'title' | 'price' | 'url'> & { transaction: ListingTransaction } & Partial<
  Pick<
    Listing,
    | 'propertyType' | 'subtype' | 'locality' | 'postalCode' | 'street' | 'houseNumber' | 'latitude' | 'longitude' | 'bedroomCount'
    | 'netHabitableSurface' | 'landSurface' | 'pictureUrl' | 'flagMain' | 'agencyName' | 'peb' | 'isAuction'
  >
>;

export type FetchedDetails = ListingDetails &
  Partial<Omit<FetchedListing, 'id' | 'source' | 'sourceId' | 'url'>>;

export interface SyncSummary {
  nouvelles: number;
  misesAJour: number;
  disparues: number;
  fusionnees: number;
  failedSources?: ListingSource[];
  shortSources?: ListingSource[];
}
