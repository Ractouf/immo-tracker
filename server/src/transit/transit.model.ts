export type TransitMode = 'metro' | 'tram' | 'bus';

export interface TransitLine {
  ref: string;
  mode: TransitMode;
  color: string | null;
  textColor: string | null;
}

export interface TransitPlatform {
  name: string;
  lat: number;
  lon: number;
  lines: number[];
}

export interface TransitNetwork {
  version: number;
  feedStart: string;
  feedEnd: string;
  serviceDate: string;
  builtAt: string;
  lines: TransitLine[];
  platforms: TransitPlatform[];
  tripLines: number[];
  connections: number[];
}

export interface NearbyStop {
  name: string;
  meters: number;
  walkMinutes: number;
  lines: Omit<TransitLine, 'mode'>[];
}

export interface ListingTransit {
  metro: NearbyStop | null;
  tram: NearbyStop | null;
  bus: NearbyStop | null;
  nearestWalkMinutes: number | null;
  source: string;
}

export interface TransitJourney {
  minutes: number;
  lines: string[];
}
