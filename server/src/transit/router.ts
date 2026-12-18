import { JourneyLeg, TransitJourney, TransitNetwork } from './transit.model';

export const STREET_DETOUR = 1.3;
export const WALK_METERS_PER_MINUTE = 80;
const ACCESS_METERS = 1200;
const TRANSFER_METERS = 400;
const TRANSFER_SLACK = 60;
const MAX_LEGS = 30;

export const walkSeconds = (meters: number) => ((meters * STREET_DETOUR) / WALK_METERS_PER_MINUTE) * 60;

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

  private track(trip: number, stops: [number, number][]): [number, number][] {
    const shape = this.network.shapes?.[this.network.tripShapes?.[trip] ?? -1];
    if (!shape || stops.length < 2) return stops;
    const start = nearestIndex(shape, stops[0], 0);
    const end = nearestIndex(shape, stops[stops.length - 1], start);
    const points: [number, number][] = [stops[0]];
    for (let i = start; i <= end; i++) points.push([shape[2 * i], shape[2 * i + 1]]);
    points.push(stops[stops.length - 1]);
    return points;
  }

  route(fromLat: number, fromLon: number, toLat: number, toLon: number, departure: number): TransitJourney | null {
    const { platforms, connections: c, tripLines, lines } = this.network;
    const stops = platforms.length;
    const arrival = new Float64Array(stops).fill(Infinity);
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

    const minutes = Math.round((best - departure) / 60);
    const origin: [number, number] = [fromLat, fromLon];
    const target: [number, number] = [toLat, toLon];
    if (bestStop === -1) return best - departure < 2 * 3600 ? { minutes, lines: [], legs: [walk(origin, target)] } : null;

    const at = (stop: number): [number, number] => [platforms[stop].lat, platforms[stop].lon];
    const ridden: string[] = [];
    const legs: JourneyLeg[] = [walk(at(bestStop), target)];
    let p = bestStop;
    for (let step = 0; step < MAX_LEGS && via[p] !== -1; step++) {
      if (via[p] <= -2) {
        const from = -via[p] - 2;
        legs.unshift(walk(at(from), at(p)));
        p = from;
        continue;
      }
      const trip = c[via[p] + 4];
      const line = lines[tripLines[trip]];
      const stopsRidden: number[] = [];
      for (let k = boarded[trip]; k <= via[p]; k += 5) if (c[k + 4] === trip) stopsRidden.push(c[k]);
      stopsRidden.push(p);
      legs.unshift({ ref: line.ref, color: line.color ?? null, points: this.track(trip, stopsRidden.map(at)) });
      ridden.unshift(line.ref);
      p = c[boarded[trip]];
    }
    legs.unshift(walk(origin, at(p)));
    return { minutes, lines: ridden.filter((ref, i) => ref !== ridden[i - 1]), legs };
  }
}

const walk = (from: [number, number], to: [number, number]): JourneyLeg => ({ ref: null, color: null, points: [from, to] });

export function nearestIndex(shape: number[], [lat, lon]: [number, number], from: number): number {
  let best = from;
  let bestMeters = Infinity;
  for (let i = from; i < shape.length / 2; i++) {
    const meters = distance(lat, lon, shape[2 * i], shape[2 * i + 1]);
    if (meters < bestMeters) [best, bestMeters] = [i, meters];
  }
  return best;
}

export function distance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(a));
}
