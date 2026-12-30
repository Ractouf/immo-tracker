import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { promises as fs } from 'fs';
import { dirname, join } from 'path';
import { NETWORK_VERSION, buildNetwork } from './helpers/gtfs.helper';
import { Router, distance, walkSeconds } from './helpers/router.helper';
import { ListingTransit, NearbyStop, TransitJourney, TransitLine, TransitMode, TransitNetwork } from './transit.type';

const GTFS_URL = process.env.STIB_GTFS_URL ?? 'https://files.mobilitydatabase.org/mdb-1088/latest.zip';
const CACHE_FILE = join(__dirname, '..', '..', 'data', 'transit-stops.json');
const MAX_AGE_DAYS = 60;
const SEARCH_RADIUS: Record<TransitMode, number> = { metro: 2000, tram: 1200, bus: 800 };
const COMMUTE_DEPARTURES = [8 * 3600, 8 * 3600 + 600, 8 * 3600 + 1200];

@Injectable()
export class TransitService {
  private readonly logger = new Logger(TransitService.name);
  private network?: Promise<{ network: TransitNetwork; router: Router }>;

  async nearby(lat: number | null, lon: number | null): Promise<ListingTransit | null> {
    if (lat === null || lon === null) return null;
    const { network } = await this.load();
    const nearest = (mode: TransitMode) => this.nearest(network, lat, lon, mode);
    const stops = { metro: nearest('metro'), tram: nearest('tram'), bus: nearest('bus') };
    const minutes = Object.values(stops).flatMap((s) => (s ? [s.walkMinutes] : []));
    return { ...stops, nearestWalkMinutes: minutes.length ? Math.min(...minutes) : null, source: `STIB - Open Data - ${network.feedStart}` };
  }

  async commute(fromLat: number, fromLon: number, toLat: number, toLon: number): Promise<TransitJourney | null> {
    const { router } = await this.load();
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
    const lines = [...lineIndexes]
      .map((l) => network.lines[l])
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

  private load(): Promise<{ network: TransitNetwork; router: Router }> {
    this.network ??= this.readOrBuild().then((network) => ({ network, router: new Router(network) })).catch((error) => {
      this.network = undefined;
      throw error;
    });
    return this.network;
  }

  private async readOrBuild(): Promise<TransitNetwork> {
    try {
      const cached = JSON.parse(await fs.readFile(CACHE_FILE, 'utf-8')) as TransitNetwork;
      if (cached.version === NETWORK_VERSION && Date.now() - Date.parse(cached.builtAt) < MAX_AGE_DAYS * 86_400_000) return cached;
    } catch (error: any) {
      if (error.code !== 'ENOENT') throw error;
    }

    this.logger.log(`Downloading STIB transit network from ${GTFS_URL}`);
    const response = await axios.get<ArrayBuffer>(GTFS_URL, { responseType: 'arraybuffer', timeout: 120_000 });
    const network = buildNetwork(new Uint8Array(response.data));
    await fs.mkdir(dirname(CACHE_FILE), { recursive: true });
    await fs.writeFile(CACHE_FILE, JSON.stringify(network), 'utf-8');
    this.logger.log(`Transit network: ${network.platforms.length} platforms, ${network.lines.length} lines (feed from ${network.feedStart}, timetable of ${network.serviceDate}, ${network.connections.length / 5} departures)`);
    return network;
  }
}

const serves = (line: TransitLine, mode: TransitMode) => line.mode === mode && !(mode === 'bus' && /^[MN]/.test(line.ref));
