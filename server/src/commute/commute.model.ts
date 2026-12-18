export interface Destination {
  id: string;
  label: string;
  address: string;
  lat: number;
  lon: number;
}

export type DestinationInput = Omit<Destination, 'id'>;

export interface ListingCommute {
  destinationId: string;
  label: string;
  transitMinutes: number | null;
  transitLines: string[];
  bikeMinutes: number | null;
  carMinutes: number | null;
  route?: string;
}
