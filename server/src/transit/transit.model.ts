export type TransitMode = 'metro' | 'tram' | 'bus';

export interface TransitLine {
  ref: string;
  mode: TransitMode;
  /** Hex without '#', as STIB publishes it. */
  color: string | null;
  textColor: string | null;
}

/** One STIB platform and the lines that stop there, from the GTFS feed. */
export interface TransitPlatform {
  name: string;
  lat: number;
  lon: number;
  /** Indexes into TransitNetwork.lines. */
  lines: number[];
}

/** What data/transit-stops.json holds: STIB's network boiled down to platforms, lines and one morning's timetable. */
export interface TransitNetwork {
  version: number;
  /** Feed version dates, for the attribution STIB's CC BY 4.0 licence asks for. */
  feedStart: string;
  feedEnd: string;
  /** The weekday whose timetable `connections` holds. */
  serviceDate: string;
  builtAt: string;
  lines: TransitLine[];
  platforms: TransitPlatform[];
  /** Line index of each timetable trip. */
  tripLines: number[];
  /** Flat groups of 5, sorted by departure: from platform, to platform, departure s, arrival s, trip. */
  connections: number[];
}

export interface NearbyStop {
  name: string;
  /** Straight-line distance. */
  meters: number;
  /** Estimate: straight line × 1.3 for streets, at 80 m per minute. */
  walkMinutes: number;
  lines: Omit<TransitLine, 'mode'>[];
}

export interface ListingTransit {
  metro: NearbyStop | null;
  tram: NearbyStop | null;
  bus: NearbyStop | null;
  /** Walking minutes to the closest stop of any mode. */
  nearestWalkMinutes: number | null;
  /** e.g. "STIB - Open Data - 2026-03-16". */
  source: string;
}

/** A public transport trip from a listing to a destination, as the router found it. */
export interface TransitJourney {
  minutes: number;
  /** Lines ridden in order, e.g. ["1", "39"]; empty when walking is fastest. */
  lines: string[];
}
