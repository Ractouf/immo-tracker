export type ListingStatus = 'pending' | 'oui' | 'peutetre' | 'non';

export interface PriceHistoryEntry {
  date: string;
  price: number;
}

export interface PublicSale {
  url: string | null;
  status: string | null;
  startAt: string | null;
  endAt: string | null;
  currentPrice: number | null;
  finalPrice: number | null;
}

export interface Listing {
  immowebId: number;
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
  groupId: number;
  groupHistory?: Listing[];
  toVisit: boolean;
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
