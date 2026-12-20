export type ShopKind = 'supermarket' | 'bakery' | 'butcher';

export interface Shop {
  kind: ShopKind;
  name: string;
  brand?: string;
  lat: number;
  lon: number;
}

export interface ShopMap {
  version: number;
  builtAt: string;
  shops: Shop[];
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
