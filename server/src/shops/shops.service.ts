import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { promises as fs } from 'fs';
import { dirname, join } from 'path';
import { distance, walkSeconds } from '../transit/helpers/router.helper';
import { ListingShops, NearbyShop, Shop, ShopKind, ShopMap } from './shop.type';

const SHOP_MAP_VERSION = 5;
const CACHE_FILE = join(__dirname, '..', '..', 'data', 'shops.json');
const MAX_AGE_DAYS = 30;
const SEARCH_RADIUS = 2000;
const SUPERMARKETS_SHOWN = 3;
const AREA = '50.70,4.15,50.97,4.60';
const OVERPASS_SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

const SUPERMARKET_CHAINS: { brand: string; match: RegExp }[] = [
  { brand: 'Colruyt', match: /colruyt/i },
  { brand: 'Okay', match: /\bokay\b/i },
  { brand: 'Louis Delhaize', match: /louis delhaize/i },
  { brand: 'Delhaize', match: /delhaize/i },
  { brand: 'Carrefour', match: /carrefour/i },
  { brand: 'Aldi', match: /\baldi\b/i },
  { brand: 'Lidl', match: /\blidl\b/i },
  { brand: 'Spar', match: /\bspar\b/i },
  { brand: 'Intermarché', match: /intermarch/i },
  { brand: 'Bio-Planet', match: /bio-planet/i },
  { brand: 'Albert Heijn', match: /albert heijn/i },
  { brand: 'Match', match: /\bmatch\b/i },
  { brand: 'Cora', match: /\bcora\b/i },
  { brand: 'Jumbo', match: /\bjumbo\b/i },
  { brand: 'Färm', match: /färm/i },
];

const SHOP_TYPES: Record<ShopKind, string> = { supermarket: 'supermarket', bakery: 'bakery', butcher: 'butcher' };

type OverpassElement = { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

@Injectable()
export class ShopsService {
  private readonly logger = new Logger(ShopsService.name);
  private map?: Promise<ShopMap>;

  async nearby(lat: number | null, lon: number | null): Promise<ListingShops | null> {
    if (lat === null || lon === null) return null;
    const { shops } = await this.load();
    return {
      supermarkets: this.nearest(shops, 'supermarket', lat, lon, SUPERMARKETS_SHOWN),
      bakery: this.nearest(shops, 'bakery', lat, lon, 1)[0] ?? null,
      butcher: this.nearest(shops, 'butcher', lat, lon, 1)[0] ?? null,
    };
  }

  private nearest(shops: Shop[], kind: ShopKind, lat: number, lon: number, count: number): NearbyShop[] {
    return shops
      .filter((shop) => shop.kind === kind)
      .map((shop) => ({ shop, meters: distance(lat, lon, shop.lat, shop.lon) }))
      .filter(({ meters }) => meters <= SEARCH_RADIUS)
      .sort((a, b) => a.meters - b.meters)
      .slice(0, count)
      .map(({ shop: { kind: _, ...shop }, meters }) => ({ ...shop, meters: Math.round(meters), walkMinutes: Math.max(1, Math.round(walkSeconds(meters) / 60)) }));
  }

  private load(): Promise<ShopMap> {
    this.map ??= this.readOrDownload().catch((error) => {
      this.map = undefined;
      throw error;
    });
    return this.map;
  }

  private async readOrDownload(): Promise<ShopMap> {
    try {
      const cached = JSON.parse(await fs.readFile(CACHE_FILE, 'utf-8')) as ShopMap;
      if (cached.version === SHOP_MAP_VERSION && Date.now() - Date.parse(cached.builtAt) < MAX_AGE_DAYS * 86_400_000) return cached;
    } catch (error: any) {
      if (error.code !== 'ENOENT') throw error;
    }

    const map: ShopMap = { version: SHOP_MAP_VERSION, builtAt: new Date().toISOString(), shops: this.toShops(await this.download()) };
    await fs.mkdir(dirname(CACHE_FILE), { recursive: true });
    await fs.writeFile(CACHE_FILE, JSON.stringify(map), 'utf-8');
    this.logger.log(`Shops: ${map.shops.length} from OpenStreetMap`);
    return map;
  }

  private async download(): Promise<OverpassElement[]> {
    const shopTypes = Object.values(SHOP_TYPES).join('|');
    const query = `[out:json][timeout:120];nwr["shop"~"^(${shopTypes})$"](${AREA});out center tags;`;
    let lastError: unknown;
    for (let attempt = 0; attempt < 6; attempt++) {
      const server = OVERPASS_SERVERS[attempt % OVERPASS_SERVERS.length];
      try {
        const response = await axios.post<{ elements?: OverpassElement[] }>(server, new URLSearchParams({ data: query }), { timeout: 180_000, headers: { 'User-Agent': 'immo-tracker' } });
        if (Array.isArray(response.data?.elements)) return response.data.elements;
        lastError = new Error(`no data from ${server}`);
      } catch (error) {
        lastError = error;
      }
      await new Promise((resolve) => setTimeout(resolve, 5_000 * 2 ** attempt));
    }
    throw lastError;
  }

  private toShops(elements: OverpassElement[]): Shop[] {
    return elements.flatMap((element) => {
      const tags = element.tags ?? {};
      const lat = element.lat ?? element.center?.lat;
      const lon = element.lon ?? element.center?.lon;
      if (lat === undefined || lon === undefined) return [];
      const kind = (Object.keys(SHOP_TYPES) as ShopKind[]).find((k) => SHOP_TYPES[k] === tags.shop);
      if (!kind) return [];
      const label = `${tags.brand ?? ''} ${tags.name ?? ''}`;
      const brand = SUPERMARKET_CHAINS.find((chain) => chain.match.test(label))?.brand;
      if (kind === 'supermarket' && !brand) return [];
      const name = tags.name ?? tags.brand ?? brand ?? kind;
      return [{ kind, name: tags['addr:street'] ? `${name}, ${tags['addr:street']}` : name, ...(kind === 'supermarket' && { brand }), lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)) }];
    });
  }
}
