/** A place you go to often (work, school…), geocoded once when added. Stored in data/destinations.json. */
export interface Destination {
  id: string;
  label: string;
  address: string;
  lat: number;
  lon: number;
}

/** How long it takes from a listing to one destination. */
export interface ListingCommute {
  destinationId: string;
  label: string;
  /** Public transport (STIB only), median of departures at 8:00, 8:10 and 8:20 on a weekday; null if over 2 hours. */
  transitMinutes: number | null;
  /** Lines ridden in order, e.g. ["1", "39"]; empty when walking is fastest. */
  transitLines: string[];
  bikeMinutes: number | null;
  /** Coordinates the bike time was computed for, to reuse it while neither end moves. */
  bikeRoute?: string;
}
