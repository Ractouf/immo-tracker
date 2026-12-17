import { TransitJourney, TransitNetwork } from './transit.model';

export const STREET_DETOUR = 1.3;
export const WALK_METERS_PER_MINUTE = 80;
// Farthest walk to or from a stop, and between two platforms when changing lines.
const ACCESS_METERS = 1200;
const TRANSFER_METERS = 400;
const TRANSFER_SLACK = 60;
const MAX_LEGS = 30;

/** Walking seconds for a straight-line distance, streets included. */
export const walkSeconds = (meters: number) => ((meters * STREET_DETOUR) / WALK_METERS_PER_MINUTE) * 60;

/**
 * Earliest-arrival journeys on one morning's timetable (Connection Scan Algorithm):
 * walk to any stop within reach, ride, change on foot between nearby platforms, walk to the destination.
 */
export class Router {
  private readonly footpaths: { to: number; seconds: number }[][];

  constructor(private readonly network: TransitNetwork) {
    this.footpaths = network.platforms.map(() => []);
    const { platforms } = network;
    for (let a = 0; a < platforms.length; a++) {
      for (let b = a + 1; b < platforms.length; b++) {
        const meters = distance(platforms[a].lat, platforms[a].lon, platforms[b].lat, platforms[b].lon);
        if (meters > TRANSFER_METERS) continue;
        const seconds = walkSeconds(meters);
        this.footpaths[a].push({ to: b, seconds });
        this.footpaths[b].push({ to: a, seconds });
      }
    }
  }

  /** Fastest trip leaving at `departure` (seconds after midnight), or null if nothing beats a 2-hour budget. */
  route(fromLat: number, fromLon: number, toLat: number, toLon: number, departure: number): TransitJourney | null {
    const { platforms, connections: c, tripLines, lines } = this.network;
    const stops = platforms.length;
    const arrival = new Float64Array(stops).fill(Infinity);
    // How each platform was reached: -1 walked from the origin, >= 0 a connection, <= -2 on foot from platform -(p + 2).
    const via = new Int32Array(stops).fill(-1);
    const boarded = new Int32Array(tripLines.length).fill(-1);
    const egress = new Float64Array(stops).fill(Infinity);

    for (let p = 0; p < stops; p++) {
      const fromOrigin = distance(fromLat, fromLon, platforms[p].lat, platforms[p].lon);
      if (fromOrigin <= ACCESS_METERS) arrival[p] = departure + walkSeconds(fromOrigin);
      const toDestination = distance(platforms[p].lat, platforms[p].lon, toLat, toLon);
      if (toDestination <= ACCESS_METERS) egress[p] = walkSeconds(toDestination);
    }

    let best = departure + Math.min(walkSeconds(distance(fromLat, fromLon, toLat, toLon)), 2 * 3600);
    let bestStop = -1;
    const reach = (p: number, time: number, how: number) => {
      arrival[p] = time;
      via[p] = how;
      if (time + egress[p] < best) {
        best = time + egress[p];
        bestStop = p;
      }
    };

    for (let i = 0; i < c.length; i += 5) {
      const [from, to, dep, arr, trip] = [c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4]];
      if (dep < departure) continue;
      if (dep >= best) break;
      if (boarded[trip] === -1) {
        const changing = via[from] >= 0 && c[via[from] + 4] !== trip;
        if (arrival[from] + (changing ? TRANSFER_SLACK : 0) > dep) continue;
        boarded[trip] = i;
      }
      if (arr >= arrival[to]) continue;
      reach(to, arr, i);
      for (const f of this.footpaths[to]) if (arr + f.seconds < arrival[f.to]) reach(f.to, arr + f.seconds, -(to + 2));
    }

    if (bestStop === -1) return best - departure < 2 * 3600 ? { minutes: Math.round((best - departure) / 60), lines: [] } : null;

    // Walk back from the last platform: each ridden trip jumps to where it was boarded.
    const ridden: string[] = [];
    let p = bestStop;
    for (let legs = 0; legs < MAX_LEGS && via[p] !== -1; legs++) {
      if (via[p] <= -2) {
        p = -via[p] - 2;
        continue;
      }
      const trip = c[via[p] + 4];
      ridden.unshift(lines[tripLines[trip]].ref);
      p = c[boarded[trip]];
    }
    return { minutes: Math.round((best - departure) / 60), lines: ridden.filter((ref, i) => ref !== ridden[i - 1]) };
  }
}

/** Haversine distance in meters. */
export function distance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(a));
}
