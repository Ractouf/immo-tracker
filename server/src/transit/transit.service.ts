import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { promises as fs } from 'fs';
import { join } from 'path';
import { NETWORK_VERSION, buildNetwork } from './helpers/gtfs.helper';
import { Router, distance, walkSeconds } from './helpers/router.helper';
import { ListingTransit, NearbyStop, TransitJourney, TransitLine, TransitMode, TransitNetwork } from './transit.type';

const DATA_DIR = join(__dirname, '..', '..', 'data');
const OPERATORS = {
  stib: { label: 'STIB', url: process.env.STIB_GTFS_URL ?? 'https://data.gtfs.be/stib/gtfs/be-stib-gtfs.zip', file: 'transit-stops.json' },
  sncb: { label: 'SNCB', url: 'https://data.gtfs.be/sncb/gtfs/be-sncb-gtfs.zip', file: 'transit-stops-sncb.json' },
};
const MAX_AGE_DAYS = 30;
const SEARCH_RADIUS: Record<TransitMode, number> = { metro: 2000, tram: 1200, bus: 800, train: 2000 };
const COMMUTE_DEPARTURES = [8 * 3600, 8 * 3600 + 600, 8 * 3600 + 1200];

type Operator = keyof typeof OPERATORS;

@Injectable()
export class TransitService {
  private readonly logger = new Logger(TransitService.name);
  private readonly networks = new Map<Operator, Promise<TransitNetwork>>();
  private router?: Router;

  async nearby(lat: number | null, lon: number | null): Promise<ListingTransit | null> {
    if (lat === null || lon === null) return null;
    const [stib, sncb] = await Promise.all([this.network('stib'), this.network('sncb')]);
    const nearest = (network: TransitNetwork, mode: TransitMode) => this.nearest(network, lat, lon, mode);
    const stops = { metro: nearest(stib, 'metro'), tram: nearest(stib, 'tram'), bus: nearest(stib, 'bus'), train: nearest(sncb, 'train') };
    const minutes = Object.values(stops).flatMap((s) => (s ? [s.walkMinutes] : []));
    return { ...stops, nearestWalkMinutes: minutes.length ? Math.min(...minutes) : null, source: `STIB - Open Data - ${stib.feedStart}, SNCB - Open Data - ${sncb.feedStart}` };
  }

  async commute(fromLat: number, fromLon: number, toLat: number, toLon: number): Promise<TransitJourney | null> {
    const router = await this.commuteRouter();
    const journeys = COMMUTE_DEPARTURES.map((t) => router.route(fromLat, fromLon, toLat, toLon, t));
    if (journeys.some((j) => !j)) return null;
    return (journeys as TransitJourney[]).sort((a, b) => a.minutes - b.minutes)[1];
  }

  private nearest(network: TransitNetwork, lat: number, lon: number, mode: TransitMode): NearbyStop | null {
    let best: { name: string; meters: number; lat: number; lon: number } | null = null;
    for (const p of network.platforms) {
      if (!p.lines.some((l) => serves(network.lines[l], mode))) continue;
      const meters = distance(lat, lon, p.lat, p.lon);
      if (meters <= SEARCH_RADIUS[mode] && (!best || meters < best.meters)) best = { name: p.name, meters, lat: p.lat, lon: p.lon };
    }
    if (!best) return null;

    const lineIndexes = new Set<number>();
    for (const p of network.platforms) {
      if (p.name !== best.name || distance(lat, lon, p.lat, p.lon) > best.meters + 300) continue;
      for (const l of p.lines) if (serves(network.lines[l], mode)) lineIndexes.add(l);
    }
    const lines = [...new Map([...lineIndexes].map((l) => [network.lines[l].ref, network.lines[l]])).values()]
      .sort((a, b) => a.ref.localeCompare(b.ref, undefined, { numeric: true }))
      .map(({ mode: _, ...line }) => line);
    return {
      name: best.name,
      meters: Math.round(best.meters),
      walkMinutes: Math.max(1, Math.round(walkSeconds(best.meters) / 60)),
      lines,
      lat: best.lat,
      lon: best.lon,
    };
  }

  private network(operator: Operator): Promise<TransitNetwork> {
    const known = this.networks.get(operator);
    if (known) return known;
    const network = this.readOrBuild(operator);
    this.networks.set(operator, network);
    network.catch(() => this.networks.delete(operator));
    return network;
  }

  private async commuteRouter(): Promise<Router> {
    const network = await this.network('stib');
    return (this.router ??= new Router(network));
  }

  private async readOrBuild(operator: Operator): Promise<TransitNetwork> {
    const { label, url, file } = OPERATORS[operator];
    const cached = await this.readCache(join(DATA_DIR, file));
    if (cached && Date.now() - Date.parse(cached.builtAt) < MAX_AGE_DAYS * 86_400_000) return cached;

    try {
      this.logger.log(`Downloading ${label} transit network from ${url}`);
      const response = await axios.get<ArrayBuffer>(url, { responseType: 'arraybuffer', timeout: 120_000 });
      const network = buildNetwork(new Uint8Array(response.data));
      await fs.mkdir(DATA_DIR, { recursive: true });
      await fs.writeFile(join(DATA_DIR, file), JSON.stringify(network), 'utf-8');
      this.logger.log(`${label} network: ${network.platforms.length} platforms, ${network.lines.length} lines (feed from ${network.feedStart}, timetable of ${network.serviceDate}, ${network.connections.length / 5} departures)`);
      return network;
    } catch (error) {
      if (!cached) throw error;
      this.logger.warn(`${label} network not refreshed, using the one from ${cached.builtAt}: ${(error as Error).message}`);
      return cached;
    }
  }

  private async readCache(path: string): Promise<TransitNetwork | null> {
    try {
      const cached = JSON.parse(await fs.readFile(path, 'utf-8')) as TransitNetwork;
      return cached.version === NETWORK_VERSION ? cached : null;
    } catch (error: any) {
      if (error.code !== 'ENOENT') throw error;
      return null;
    }
  }
}

const serves = (line: TransitLine, mode: TransitMode) => line.mode === mode && !(mode === 'bus' && /^[MNT]/.test(line.ref));
