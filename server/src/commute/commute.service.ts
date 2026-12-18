import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { dirname, join } from 'path';
import { Listing } from '../listings/listing.model';
import { TransitService } from '../transit/transit.service';
import { Destination, ListingCommute } from './commute.model';

const DESTINATIONS_FILE = join(__dirname, '..', '..', 'data', 'destinations.json');
const USER_AGENT = 'immo-tracker/0.1 (personal listing tracker)';
const GEOCODE_URL = 'https://nominatim.openstreetmap.org/search';
const ROUTED_URLS = {
  bike: 'https://routing.openstreetmap.de/routed-bike/table/v1/driving',
  car: 'https://routing.openstreetmap.de/routed-car/table/v1/driving',
};
const ROUTED_BATCH = 50;

type RoutedMode = keyof typeof ROUTED_URLS;
const MINUTES_FIELD = { bike: 'bikeMinutes', car: 'carMinutes' } as const;

@Injectable()
export class CommuteService {
  private readonly logger = new Logger(CommuteService.name);

  constructor(private readonly transit: TransitService) { }

  async destinations(): Promise<Destination[]> {
    try {
      return JSON.parse(await fs.readFile(DESTINATIONS_FILE, 'utf-8')) as Destination[];
    } catch (error: any) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  async addDestination(label: string, address: string): Promise<Destination> {
    if (!label?.trim() || !address?.trim()) throw new BadRequestException('label and address are required');
    const response = await axios.get<{ lat: string; lon: string }[]>(GEOCODE_URL, {
      params: { q: address, format: 'json', limit: 1, countrycodes: 'be' },
      headers: { 'User-Agent': USER_AGENT },
      timeout: 15_000,
    });
    const place = response.data[0];
    if (!place) throw new BadRequestException(`Adresse introuvable : ${address}`);
    const destination = { id: randomUUID(), label: label.trim(), address: address.trim(), lat: Number(place.lat), lon: Number(place.lon) };
    await this.saveDestinations([...(await this.destinations()), destination]);
    return destination;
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

    const bikeByDestination = new Map<string, Map<Listing, number | null>>();
    const carByDestination = new Map<string, Map<Listing, number | null>>();
    for (const d of destinations) {
      bikeByDestination.set(d.id, await this.routedTimes(located, d, 'bike'));
      carByDestination.set(d.id, await this.routedTimes(located, d, 'car'));
    }

    for (const listing of located) {
      const lat = listing.latitude as number;
      const lon = listing.longitude as number;
      listing.commute = [];
      for (const d of destinations) {
        const journey = await this.transit.commute(lat, lon, d.lat, d.lon).catch(() => null);
        listing.commute.push({
          destinationId: d.id,
          label: d.label,
          transitMinutes: journey?.minutes ?? null,
          transitLines: journey?.lines ?? [],
          bikeMinutes: bikeByDestination.get(d.id)?.get(listing) ?? null,
          carMinutes: carByDestination.get(d.id)?.get(listing) ?? null,
          route: route(listing, d),
        });
      }
      listing.commuteTransitMinutes = worst(listing.commute.map((c) => c.transitMinutes));
      listing.commuteBikeMinutes = worst(listing.commute.map((c) => c.bikeMinutes));
      listing.commuteCarMinutes = worst(listing.commute.map((c) => c.carMinutes));
    }
    return located.length;
  }

  private async routedTimes(listings: Listing[], d: Destination, mode: RoutedMode): Promise<Map<Listing, number | null>> {
    const field = MINUTES_FIELD[mode];
    const times = new Map<Listing, number | null>();
    const missing: Listing[] = [];
    for (const listing of listings) {
      const cached = listing.commute?.find((c) => c.destinationId === d.id);
      const minutes = cached?.[field];
      if (cached?.route === route(listing, d) && minutes != null) times.set(listing, minutes);
      else missing.push(listing);
    }

    for (let i = 0; i < missing.length; i += ROUTED_BATCH) {
      const batch = missing.slice(i, i + ROUTED_BATCH);
      const coordinates = [...batch.map((l) => `${l.longitude},${l.latitude}`), `${d.lon},${d.lat}`].join(';');
      try {
        const response = await axios.get<{ durations?: (number | null)[][] }>(`${ROUTED_URLS[mode]}/${coordinates}`, {
          params: { sources: batch.map((_, j) => j).join(';'), destinations: batch.length },
          headers: { 'User-Agent': USER_AGENT },
          timeout: 15_000,
        });
        batch.forEach((listing, j) => {
          const seconds = response.data.durations?.[j]?.[0];
          times.set(listing, seconds == null ? null : Math.round(seconds / 60));
        });
      } catch (error) {
        this.logger.warn(`${mode} times to ${d.label} skipped: ${(error as Error).message}`);
        break;
      }
    }
    return times;
  }

  private async saveDestinations(destinations: Destination[]): Promise<void> {
    await fs.mkdir(dirname(DESTINATIONS_FILE), { recursive: true });
    await fs.writeFile(DESTINATIONS_FILE, JSON.stringify(destinations, null, 2), 'utf-8');
  }
}

const worst = (minutes: (number | null)[]) => (minutes.some((m) => m === null) ? null : Math.max(...(minutes as number[])));

const route = (l: Listing, d: Destination) => `${l.longitude},${l.latitude};${d.lon},${d.lat}`;
