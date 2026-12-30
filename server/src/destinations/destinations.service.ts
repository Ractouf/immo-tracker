import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import axios from 'axios';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { dirname, join } from 'path';
import { Listing } from '../listings/listing.type';
import { TransitJourney } from '../transit/transit.type';
import { TransitService } from '../transit/transit.service';
import { COMMUTE_MODES, Destination, DestinationInput, ListingCommute } from './destination.type';

const DESTINATIONS_FILE = join(__dirname, '..', '..', 'data', 'destinations.json');
const USER_AGENT = 'immo-tracker/0.1 (personal listing tracker)';
const SEARCH_URL = 'https://photon.komoot.io/api/';
const BELGIUM_BBOX = '2.5,49.5,6.4,51.5';
const ROUTED_URLS = {
  bike: 'https://routing.openstreetmap.de/routed-bike/table/v1/driving',
  car: 'https://routing.openstreetmap.de/routed-car/table/v1/driving',
};
const ROUTED_BATCH = 300;

type RoutedMode = keyof typeof ROUTED_URLS;
const MINUTES_FIELD = { bike: 'bikeMinutes', car: 'carMinutes' } as const;

@Injectable()
export class DestinationsService {
  private readonly logger = new Logger(DestinationsService.name);

  constructor(private readonly transitService: TransitService) { }

  async destinations(): Promise<Destination[]> {
    try {
      return JSON.parse(await fs.readFile(DESTINATIONS_FILE, 'utf-8')) as Destination[];
    } catch (error: any) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  async addDestination(input: DestinationInput): Promise<Destination> {
    const destination = { id: randomUUID(), ...parseDestination(input) };
    await this.saveDestinations([...(await this.destinations()), destination]);
    return destination;
  }

  async updateDestination(id: string, input: DestinationInput): Promise<Destination> {
    const all = await this.destinations();
    if (!all.some((d) => d.id === id)) throw new NotFoundException(`Destination ${id} introuvable`);
    const destination = { id, ...parseDestination(input) };
    await this.saveDestinations(all.map((d) => (d.id === id ? destination : d)));
    return destination;
  }

  async journey(id: string, lat: number, lon: number): Promise<TransitJourney | null> {
    const destination = (await this.destinations()).find((d) => d.id === id);
    if (!destination) throw new NotFoundException(`Destination ${id} introuvable`);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new BadRequestException('lat and lon are required');
    return this.transitService.commute(lat, lon, destination.lat, destination.lon);
  }

  async searchAddresses(query: string): Promise<AddressMatch[]> {
    if (!query?.trim() || query.trim().length < 3) return [];
    const response = await axios.get<{ features: PhotonFeature[] }>(SEARCH_URL, {
      params: { q: query.trim(), lang: 'fr', limit: 8, bbox: BELGIUM_BBOX },
      headers: { 'User-Agent': USER_AGENT },
      timeout: 10_000,
    });
    const places = response.data.features
      .filter((f) => f.properties.countrycode === 'BE')
      .map((f) => ({
        address: placeLabel(f.properties),
        street: f.properties.street ?? (f.properties.osm_key === 'highway' ? (f.properties.name ?? null) : null),
        houseNumber: f.properties.housenumber ?? null,
        postalCode: f.properties.postcode ?? null,
        lon: f.geometry.coordinates[0],
        lat: f.geometry.coordinates[1],
      }));
    return [...new Map(places.map((p) => [p.address, p])).values()].slice(0, 5);
  }

  async removeDestination(id: string): Promise<void> {
    await this.saveDestinations((await this.destinations()).filter((d) => d.id !== id));
  }

  async fill(all: Listing[]): Promise<number> {
    const destinations = await this.destinations();
    const live = all.filter((l) => !l.removedAt);
    const located = live.filter((l) => destinations.length && l.latitude !== null && l.longitude !== null);
    for (const listing of live) {
      if (located.includes(listing)) continue;
      listing.commute = undefined;
      listing.commuteTransitMinutes = listing.commuteBikeMinutes = listing.commuteCarMinutes = null;
    }

    const [bike, car] = await Promise.all([this.routedTimes(located, destinations, 'bike'), this.routedTimes(located, destinations, 'car')]);

    for (const listing of located) {
      const lat = listing.latitude as number;
      const lon = listing.longitude as number;
      listing.commute = [];
      for (const d of destinations) {
        const journey = await this.transitService.commute(lat, lon, d.lat, d.lon).catch(() => null);
        listing.commute.push({
          destinationId: d.id,
          label: d.label,
          transitMinutes: journey?.minutes ?? null,
          transitLines: journey?.lines ?? [],
          bikeMinutes: bike.get(route(listing, d)) ?? null,
          carMinutes: car.get(route(listing, d)) ?? null,
          route: route(listing, d),
        });
      }
      listing.commuteTransitMinutes = worst(listing.commute.map((c) => c.transitMinutes));
      listing.commuteBikeMinutes = worst(listing.commute.map((c) => c.bikeMinutes));
      listing.commuteCarMinutes = worst(listing.commute.map((c) => c.carMinutes));
    }
    return located.length;
  }

  private async routedTimes(listings: Listing[], destinations: Destination[], mode: RoutedMode): Promise<Map<string, number | null>> {
    const field = MINUTES_FIELD[mode];
    const times = new Map<string, number | null>();
    const origins = new Map<string, Listing>();
    const targets = new Set<Destination>();
    for (const listing of listings) {
      for (const d of destinations) {
        const cached = listing.commute?.find((c) => c.destinationId === d.id);
        const minutes = cached?.[field];
        if (cached?.route === route(listing, d) && minutes != null) times.set(route(listing, d), minutes);
        else {
          origins.set(point(listing), listing);
          targets.add(d);
        }
      }
    }

    const pending = [...origins.values()];
    const goal = [...targets];
    for (let i = 0; i < pending.length; i += ROUTED_BATCH) {
      const batch = pending.slice(i, i + ROUTED_BATCH);
      const coordinates = [...batch.map((l) => [l.longitude, l.latitude]), ...goal.map((d) => [d.lon, d.lat])].map((p) => p.map((v) => Number(v).toFixed(5)).join(',')).join(';');
      try {
        const response = await this.politeGet<{ durations?: (number | null)[][] }>(`${ROUTED_URLS[mode]}/${coordinates}`, {
          sources: batch.map((_, j) => j).join(';'),
          destinations: goal.map((_, k) => batch.length + k).join(';'),
          annotations: 'duration',
        });
        batch.forEach((listing, j) =>
          goal.forEach((d, k) => {
            const seconds = response.data.durations?.[j]?.[k];
            times.set(route(listing, d), seconds == null ? null : Math.round(seconds / 60));
          }),
        );
      } catch (error) {
        this.logger.warn(`${mode} times skipped: ${(error as Error).message}`);
        break;
      }
    }
    return times;
  }

  private async politeGet<T>(url: string, params: Record<string, string>, attempt = 1): Promise<{ data: T }> {
    try {
      return await axios.get<T>(url, { params, headers: { 'User-Agent': USER_AGENT }, timeout: 30_000 });
    } catch (error) {
      if (!axios.isAxiosError(error) || error.response?.status !== 429 || attempt >= 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 10_000));
      return this.politeGet(url, params, attempt + 1);
    }
  }

  private async saveDestinations(destinations: Destination[]): Promise<void> {
    await fs.mkdir(dirname(DESTINATIONS_FILE), { recursive: true });
    await fs.writeFile(DESTINATIONS_FILE, JSON.stringify(destinations, null, 2), 'utf-8');
  }
}

const worst = (minutes: (number | null)[]) => (minutes.some((m) => m === null) ? null : Math.max(...(minutes as number[])));

const point = (l: Listing) => `${l.longitude},${l.latitude}`;

const route = (l: Listing, d: Destination) => `${point(l)};${d.lon},${d.lat}`;

type AddressMatch = Omit<DestinationInput, 'label'> & { street: string | null; houseNumber: string | null; postalCode: string | null };

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; osm_key?: string; street?: string; housenumber?: string; postcode?: string; city?: string; locality?: string; countrycode?: string };
}

function placeLabel(p: PhotonFeature['properties']): string {
  const street = [p.street, p.housenumber].filter(Boolean).join(' ');
  const town = [p.postcode, p.city ?? p.locality].filter(Boolean).join(' ');
  const name = p.name && !p.housenumber && p.name !== p.street ? p.name : null;
  return [name, street, town].filter(Boolean).join(', ');
}

function parseDestination(input: DestinationInput): DestinationInput {
  const label = input?.label?.trim();
  const address = input?.address?.trim();
  if (!label || !address || !Number.isFinite(input.lat) || !Number.isFinite(input.lon)) throw new BadRequestException('label, address, lat and lon are required');
  const preferred = COMMUTE_MODES.filter((mode) => Array.isArray(input.preferred) && input.preferred.includes(mode));
  return { label, address, lat: input.lat, lon: input.lon, preferred };
}
