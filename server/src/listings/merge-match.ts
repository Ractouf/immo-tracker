import type { Listing } from './listing.model';

/**
 * Are two ads the same flat? One set of rules for the automatic merge at sync and for the suggestions on the
 * Doublons page.
 *
 * Built for rentals in Brussels: a building often has several flats for rent at once, from the same agency, at
 * the same price, with copy-pasted text. So the same address is never enough. A known difference in floor,
 * bedrooms or size means two flats, whatever else matches.
 */

export type MatchVerdict = 'same' | 'likely' | 'different';

export interface MatchResult {
  verdict: MatchVerdict;
  score: number;
  /** What points to the same flat, in French, for the page. */
  reasons: string[];
  /** What proves two flats; any one makes the verdict "different". */
  conflicts: string[];
}

/** The fields compared; a Listing has them all. */
export type Comparable = Pick<
  Listing,
  | 'source' | 'transaction' | 'postalCode' | 'price' | 'bedroomCount' | 'netHabitableSurface' | 'floor' | 'peb'
  | 'street' | 'houseNumber' | 'latitude' | 'longitude' | 'agencyName'
>;

/** Suggested on the Doublons page from this score. */
export const LIKELY_SCORE = 8;
/** Merged at sync without asking from this score, and only when `sameForSure` also holds. */
export const SAME_SCORE = 14;

/** `text` is how alike the two ads' descriptions are, 0 to 1 (`textSimilarity`), or null when one is missing. */
export function compareListings(a: Comparable, b: Comparable, text: number | null = null): MatchResult {
  const reasons: string[] = [];
  const conflicts: string[] = [];
  let score = 0;
  const add = (points: number, reason?: string) => {
    score += points;
    if (reason) reasons.push(reason);
  };

  if (a.transaction !== b.transaction) conflicts.push('Pas la même transaction');

  // Where. Postal codes can differ along a commune border: only a problem when the place differs too.
  const address = sameAddress(a, b);
  const metres = metresBetween(a, b);
  if (a.postalCode !== b.postalCode && address !== true && (metres === null || metres > 50)) conflicts.push('Pas la même commune');
  const boxA = box(a.houseNumber);
  const boxB = box(b.houseNumber);
  if (address === true && boxA && boxB) {
    if (boxA === boxB) add(3, `Même boîte (${boxA})`);
    else conflicts.push(`Boîtes différentes (${[boxA, boxB].sort().join(' et ')})`);
  }
  if (address === true) add(6, 'Même adresse');
  else if (metres !== null && metres <= 30) add(4, 'Même endroit sur la carte');
  else if (metres !== null && metres <= 120) add(1, `À ${Math.round(metres)} m`);
  else if (metres !== null && metres > 300) conflicts.push(`À ${metres >= 1000 ? (metres / 1000).toFixed(1) + ' km' : Math.round(metres) + ' m'} l’un de l’autre`);
  if (address === false && (metres === null || metres > 30)) conflicts.push('Pas la même adresse');

  // Which flat in the building.
  if (a.floor != null && b.floor != null) {
    if (a.floor === b.floor) add(3, 'Même étage');
    else conflicts.push(`Étages différents (${pair(a.floor, b.floor)})`);
  }
  if (a.bedroomCount != null && b.bedroomCount != null) {
    if (a.bedroomCount === b.bedroomCount) add(1, 'Mêmes chambres');
    else conflicts.push(`Chambres différentes (${pair(a.bedroomCount, b.bedroomCount)})`);
  }
  if (a.netHabitableSurface && b.netHabitableSurface) {
    const gap = Math.abs(a.netHabitableSurface - b.netHabitableSurface);
    if (gap === 0) add(4, 'Même surface');
    else if (gap <= 2) add(3, 'Surface presque identique');
    else if (gap > Math.max(3, 0.1 * Math.max(a.netHabitableSurface, b.netHabitableSurface))) {
      conflicts.push(`Surfaces différentes (${pair(a.netHabitableSurface, b.netHabitableSurface)} m²)`);
    }
  }

  // The offer.
  if (a.price != null && b.price != null) {
    const gap = Math.abs(a.price - b.price) / Math.max(a.price, b.price);
    if (gap === 0) add(3, 'Même prix');
    else if (gap <= 0.05) add(1, 'Prix proche');
    else if (gap > 0.25) conflicts.push(`Prix très différents (${pair(a.price, b.price)} €)`);
  }
  const pebA = normalizePeb(a.peb);
  const pebB = normalizePeb(b.peb);
  if (pebA && pebB) add(pebA === pebB ? 1 : -4, pebA === pebB ? 'Même PEB' : undefined);
  if (sameAgency(a.agencyName, b.agencyName)) add(2, 'Même agence');
  if (text !== null) {
    if (text >= 0.6) add(5, 'Même texte d’annonce');
    else if (text >= 0.35) add(2, 'Texte d’annonce proche');
  }
  if (a.source !== b.source) add(1);

  // A suggestion needs the place (same address or within 120 m) and something about the flat itself (floor, size,
  // box or the same ad text): agencies and student-housing sites post look-alike ads for every unit of a street.
  const placeKnown = address === true || (metres !== null && metres <= 120);
  const flatKnown =
    (a.floor != null && a.floor === b.floor) ||
    (!!a.netHabitableSurface && !!b.netHabitableSurface && Math.abs(a.netHabitableSurface - b.netHabitableSurface) <= 2) ||
    (!!boxA && boxA === boxB) ||
    (text !== null && text >= 0.6);
  const verdict: MatchVerdict =
    conflicts.length || !placeKnown || !flatKnown ? 'different' : score >= SAME_SCORE && sameForSure(a, b, text) ? 'same' : score >= LIKELY_SCORE ? 'likely' : 'different';
  return { verdict, score, reasons, conflicts };
}

/**
 * Safe to merge without asking: another site, the same place and price, and either the floor known on both sides
 * or the same ad text. Without one of those, two identical flats in a new building would be merged.
 */
function sameForSure(a: Comparable, b: Comparable, text: number | null): boolean {
  if (a.source === b.source || a.price == null || a.price !== b.price) return false;
  const metres = metresBetween(a, b);
  if (sameAddress(a, b) !== true && (metres === null || metres > 50)) return false;
  if (a.bedroomCount != null && b.bedroomCount != null && a.bedroomCount !== b.bedroomCount) return false;
  const floorKnown = a.floor != null && b.floor != null;
  return floorKnown || (text !== null && text >= 0.6);
}

/** true or false when both street and number are known; null when one is missing. */
export function sameAddress(a: Comparable, b: Comparable): boolean | null {
  const numberA = leadingNumber(a.houseNumber ?? a.street);
  const numberB = leadingNumber(b.houseNumber ?? b.street);
  if (!a.street || !b.street || !numberA || !numberB) return null;
  return streetKey(a.street) === streetKey(b.street) && numberA === numberB;
}

/** "Rue De Genève - Genèvestraat" and "rue de geneve" are one street: the French part, without accents or punctuation. */
function streetKey(street: string): string {
  return plain(street.split(/\s[-–/]\s/)[0].replace(/\b\d+\s*[a-z]?\s*$/i, ''));
}

/** The flat's box after the building number: "19 503" → "503", "55 5E7" → "5E7", "6 bte 19" → "19"; null when none. */
export function box(houseNumber: string | null | undefined): string | null {
  // "760-764" is a range of numbers, not a box: drop the range's end first.
  const rest = (houseNumber ?? '').trim().replace(/^(\d+)\s*[-–/]\s*\d+/, '$1').match(/^\d+\s*[a-z]?\b\s*(?:bte|bus|boite|boîte|b)?\.?\s*(\S.*)?$/i)?.[1];
  if (!rest) return null;
  const key = rest.replace(/\s/g, '').toUpperCase();
  // "107 107": the number repeated, not a box.
  return key === leadingNumber(houseNumber) ? null : key;
}

/** "6 bte 19", "6B" and "6" are the same building. */
function leadingNumber(value: string | null | undefined): string {
  return (value ?? '').match(/\d+/)?.[0] ?? '';
}

function normalizePeb(peb: string | null | undefined): string | null {
  const letter = (peb ?? '').toUpperCase().match(/^[A-G]/)?.[0];
  return letter ?? null;
}

/** "CENTURY 21 Souverain" and "Century 21 - Souverain": compared on their letters and digits, the shorter as a prefix. */
export function sameAgency(a: string | null | undefined, b: string | null | undefined): boolean {
  const ka = plain(a ?? '');
  const kb = plain(b ?? '');
  if (ka.length < 4 || kb.length < 4 || ka === 'private' || kb === 'private') return false;
  const [short, long] = ka.length <= kb.length ? [ka, kb] : [kb, ka];
  return long.startsWith(short.slice(0, Math.max(6, Math.min(short.length, 12))));
}

export function metresBetween(a: Comparable, b: Comparable): number | null {
  if (a.latitude == null || a.longitude == null || b.latitude == null || b.longitude == null) return null;
  const toRad = Math.PI / 180;
  const x = (b.longitude - a.longitude) * toRad * Math.cos(((a.latitude + b.latitude) / 2) * toRad);
  const y = (b.latitude - a.latitude) * toRad;
  return 6371000 * Math.hypot(x, y);
}

/** How alike two descriptions are, 0 to 1: shared runs of three words over all runs (Jaccard on shingles). */
export function textSimilarity(a: string | null | undefined, b: string | null | undefined): number | null {
  return shingleSimilarity(shingles(a), shingles(b));
}

/** Same as textSimilarity, on shingles computed once per ad (the Doublons page compares each ad many times). */
export function shingleSimilarity(sa: Set<string>, sb: Set<string>): number | null {
  if (sa.size < 8 || sb.size < 8) return null;
  let shared = 0;
  for (const s of sa) if (sb.has(s)) shared += 1;
  return shared / (sa.size + sb.size - shared);
}

export function shingles(text: string | null | undefined): Set<string> {
  const words = plainWords(text ?? '');
  const result = new Set<string>();
  for (let i = 0; i + 2 < words.length; i += 1) result.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  return result;
}

const STATUS_STRENGTH: Record<Listing['status'], number> = { oui: 3, peutetre: 2, non: 1, pending: 0 };

/**
 * The member whose choices a merged group keeps, so a merge never hides an Oui or a visit: an open visit first,
 * then Oui, Peut-être, Non, unsorted; a live ad before a gone one.
 */
export function strongestChoice<T extends Pick<Listing, 'status' | 'removedAt'>>(members: T[], hasOpenVisit: (listing: T) => boolean): T {
  const strength = (l: T) => (hasOpenVisit(l) ? 10 : 0) + STATUS_STRENGTH[l.status] + (l.removedAt ? 0 : 0.5);
  return [...members].sort((a, b) => strength(b) - strength(a))[0];
}

/** "Étages différents (1 et 5)", "(3 et 5)"... become one line: "Étages différents (1, 3 et 5)". */
export function summarizeConflicts(conflicts: string[]): string[] {
  const byKind = new Map<string, { values: Set<string>; unit: string }>();
  for (const conflict of conflicts) {
    const [, kind, x, y, unit] = conflict.match(/^(.*) \((.+) et (.+?)( m²| €)?\)$/) ?? [undefined, conflict, '', '', ''];
    const entry = byKind.get(kind!) ?? byKind.set(kind!, { values: new Set(), unit: unit ?? '' }).get(kind!)!;
    for (const value of [x, y]) if (value) entry.values.add(value);
  }
  return [...byKind].map(([kind, { values, unit }]) => {
    const list = [...values].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    return list.length ? `${kind} (${list.slice(0, -1).join(', ')}${list.length > 1 ? ' et ' : ''}${list.at(-1)}${unit})` : kind;
  });
}

/** "1 et 5" whichever ad comes first, so a group lists each difference once. */
const pair = (x: number, y: number) => `${Math.min(x, y)} et ${Math.max(x, y)}`;

const plainWords = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const plain = (text: string) => plainWords(text).join('');
