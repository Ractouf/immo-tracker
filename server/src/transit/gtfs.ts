import { strFromU8, unzipSync } from 'fflate';
import { TransitLine, TransitMode, TransitNetwork, TransitPlatform } from './transit.model';

/** Bump when TransitNetwork's shape changes, so older cache files get rebuilt. */
export const NETWORK_VERSION = 2;

// GTFS route_type values STIB uses.
const MODES: Record<string, TransitMode> = { '0': 'tram', '1': 'metro', '3': 'bus' };
const NEEDED = new Set(['stops.txt', 'routes.txt', 'trips.txt', 'stop_times.txt', 'feed_info.txt', 'calendar.txt', 'calendar_dates.txt']);
// The timetable kept for commutes: one weekday morning, enough for departures between 8:00 and 8:30.
const WINDOW_START = 6.5 * 3600;
const WINDOW_END = 10.5 * 3600;

/** Builds the platform → lines index and a weekday-morning timetable from a STIB GTFS zip. */
export function buildNetwork(zip: Uint8Array): TransitNetwork {
  const files = unzipSync(zip, { filter: (file) => NEEDED.has(file.name) });
  const text = (name: string) => {
    const file = files[name];
    if (!file) throw new Error(`GTFS feed has no ${name}`);
    return strFromU8(file);
  };
  const table = (name: string) => (files[name] ? parseCsv(text(name)) : []);

  const feed = table('feed_info.txt')[0] ?? {};
  const serviceDate = pickWeekday(feed.feed_start_date ?? '');
  const running = runningServices(table('calendar.txt'), table('calendar_dates.txt'), serviceDate);

  const lines: TransitLine[] = [];
  const lineIndexByRoute = new Map<string, number>();
  for (const r of table('routes.txt')) {
    const mode = MODES[r.route_type];
    if (!mode) continue;
    lineIndexByRoute.set(r.route_id, lines.push({ ref: r.route_short_name, mode, color: r.route_color || null, textColor: r.route_text_color || null }) - 1);
  }

  const lineByTrip = new Map<string, number>();
  const timetableTrip = new Map<string, number>(); // trip_id → index into tripLines, for trips running on serviceDate
  const tripLines: number[] = [];
  for (const t of table('trips.txt')) {
    const line = lineIndexByRoute.get(t.route_id);
    if (line === undefined) continue;
    lineByTrip.set(t.trip_id, line);
    if (running.has(t.service_id)) timetableTrip.set(t.trip_id, tripLines.push(line) - 1);
  }

  const platforms: TransitPlatform[] = [];
  const platformByStop = new Map<string, number>();
  for (const s of table('stops.txt')) {
    if (s.location_type && s.location_type !== '0') continue;
    platformByStop.set(s.stop_id, platforms.push({ name: titleCase(s.stop_name), lat: Number(s.stop_lat), lon: Number(s.stop_lon), lines: [] }) - 1);
  }

  // stop_times.txt is the big one (~80 MB): split lines by hand, keep only what's needed.
  const linesByPlatform = new Map<number, Set<number>>();
  const stopsByTrip = new Map<number, [seq: number, platform: number, arrival: number, departure: number][]>();
  const stopTimes = text('stop_times.txt').split('\n');
  const header = stopTimes[0].trim().split(',');
  const col = (name: string) => header.indexOf(name);
  const [tripCol, stopCol, seqCol, arrCol, depCol] = [col('trip_id'), col('stop_id'), col('stop_sequence'), col('arrival_time'), col('departure_time')];
  for (let i = 1; i < stopTimes.length; i++) {
    const cols = stopTimes[i].split(',');
    const line = lineByTrip.get(cols[tripCol]);
    const platform = platformByStop.get(cols[stopCol]?.trim());
    if (line === undefined || platform === undefined) continue;
    let served = linesByPlatform.get(platform);
    if (!served) linesByPlatform.set(platform, (served = new Set()));
    served.add(line);

    const trip = timetableTrip.get(cols[tripCol]);
    if (trip === undefined) continue;
    let stops = stopsByTrip.get(trip);
    if (!stops) stopsByTrip.set(trip, (stops = []));
    stops.push([Number(cols[seqCol]), platform, seconds(cols[arrCol]), seconds(cols[depCol])]);
  }
  for (const [platform, served] of linesByPlatform) platforms[platform].lines = [...served].sort((a, b) => a - b);

  // Each hop between two consecutive stops of a trip is one connection, sorted by departure for the router.
  const hops: [from: number, to: number, departure: number, arrival: number, trip: number][] = [];
  for (const [trip, stops] of stopsByTrip) {
    stops.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < stops.length; i++) {
      const departure = stops[i - 1][3];
      if (departure >= WINDOW_START && departure <= WINDOW_END) hops.push([stops[i - 1][1], stops[i][1], departure, stops[i][2], trip]);
    }
  }
  hops.sort((a, b) => a[2] - b[2]);

  return {
    version: NETWORK_VERSION,
    feedStart: isoDate(feed.feed_start_date),
    feedEnd: isoDate(feed.feed_end_date),
    serviceDate: isoDate(serviceDate),
    builtAt: new Date().toISOString(),
    lines,
    platforms,
    tripLines,
    connections: hops.flat(),
  };
}

/** The first Tuesday of the feed: an ordinary weekday, past the feed's first day in case it's partial. */
function pickWeekday(feedStart: string): string {
  const date = new Date(`${isoDate(feedStart) || new Date().toISOString().slice(0, 10)}T12:00:00Z`);
  do date.setUTCDate(date.getUTCDate() + 1);
  while (date.getUTCDay() !== 2);
  return date.toISOString().slice(0, 10).replaceAll('-', '');
}

function runningServices(calendar: Record<string, string>[], exceptions: Record<string, string>[], date: string): Set<string> {
  const weekday = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date(`${isoDate(date)}T12:00:00Z`).getUTCDay()];
  const running = new Set(calendar.filter((c) => c[weekday] === '1' && c.start_date <= date && date <= c.end_date).map((c) => c.service_id));
  for (const e of exceptions) {
    if (e.date !== date) continue;
    if (e.exception_type === '1') running.add(e.service_id);
    else running.delete(e.service_id);
  }
  return running;
}

/** "08:05:30" → seconds after midnight (GTFS allows hours past 24). */
const seconds = (time = '') => {
  const [h, m, s] = time.trim().split(':').map(Number);
  return h * 3600 + m * 60 + (s || 0);
};

/** Minimal RFC 4180 reader: quoted fields may hold commas and doubled quotes. */
function parseCsv(text: string): Record<string, string>[] {
  const rows = text.replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).map(splitCsvLine);
  const [header, ...body] = rows;
  return body.map((cells) => Object.fromEntries(header.map((key, i) => [key, cells[i] ?? ''])));
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted && char === '"' && line[i + 1] === '"') {
      cell += '"';
      i++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      cells.push(cell);
      cell = '';
    } else {
      cell += char;
    }
  }
  cells.push(cell);
  return cells;
}

const isoDate = (yyyymmdd = '') => (yyyymmdd.length === 8 ? `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6)}` : '');

// STIB names are upper case ("GARE DE L'OUEST"): "Gare De L'ouest" reads better on a card.
const titleCase = (name: string) => name.toLowerCase().replace(/(^|[\s\-'(/])(\p{L})/gu, (_, sep: string, letter: string) => sep + letter.toUpperCase());
