import type { MatchListing, Matcher } from './merge-match';
import { metresBetween, plain, plainWords, streetKey } from './match-utils';

const MIN_SCORE = 8;
const SAME_PLACE_METRES = 30;
const NEAR_METRES = 120;
const FAR_METRES = 300;
const BORDER_METRES = 50;
const SAME_TEXT = 0.6;
const CLOSE_TEXT = 0.35;

interface Comparison {
  score: number;
  reasons: string[];
  different: boolean;
}

export const apartmentMatcher: Matcher = {
  autoMergeScore: 18,
  suggest(source, candidates) {
    return candidates
      .filter((candidate) => apartmentMatcher.isPossible(source, candidate))
      .map((candidate) => ({ candidate, comparison: compare(source, candidate) }))
      .filter(({ comparison }) => !comparison.different)
      .map(({ candidate, comparison }) => ({ listing: candidate, score: comparison.score, reasons: comparison.reasons }))
      .sort((a, b) => b.score - a.score);
  },

  isPossible(source, candidate) {
    return candidate.transaction === source.transaction;
  },
};

function compare(a: MatchListing, b: MatchListing): Comparison {
  const reasons: string[] = [];
  let score = 0;
  let different = false;
  const add = (points: number, reason?: string) => {
    score += points;
    if (reason) reasons.push(reason);
  };
  const ruleOut = () => {
    different = true;
  };

  const address = sameAddress(a, b);
  const metres = metresBetween(a, b);
  if (a.postalCode !== b.postalCode && address !== true && (metres === null || metres > BORDER_METRES)) ruleOut();
  const boxA = box(a.houseNumber);
  const boxB = box(b.houseNumber);
  if (address === true && boxA && boxB) {
    if (boxA === boxB) add(3, `Même boîte (${boxA})`);
    else ruleOut();
  }
  if (address === true) add(6, 'Même adresse');
  else if (metres !== null && metres <= SAME_PLACE_METRES) add(4, 'Même endroit sur la carte');
  else if (metres !== null && metres <= NEAR_METRES) add(1, `À ${Math.round(metres)} m`);
  else if (metres !== null && metres > FAR_METRES) ruleOut();
  if (address === false && (metres === null || metres > SAME_PLACE_METRES)) ruleOut();

  if (a.floor != null && b.floor != null) {
    if (a.floor === b.floor) add(3, 'Même étage');
    else ruleOut();
  }
  if (a.bedroomCount != null && b.bedroomCount != null) {
    if (a.bedroomCount === b.bedroomCount) add(1, 'Mêmes chambres');
    else ruleOut();
  }
  if (a.netHabitableSurface && b.netHabitableSurface) {
    const gap = Math.abs(a.netHabitableSurface - b.netHabitableSurface);
    if (gap === 0) add(4, 'Même surface');
    else if (gap <= 2) add(3, 'Surface presque identique');
    else if (gap > Math.max(3, 0.1 * Math.max(a.netHabitableSurface, b.netHabitableSurface))) ruleOut();
  }

  if (a.price != null && b.price != null) {
    const gap = Math.abs(a.price - b.price) / Math.max(a.price, b.price);
    if (gap === 0) add(3, 'Même prix');
    else if (gap <= 0.05) add(1, 'Prix proche');
    else if (gap > 0.25) ruleOut();
  }
  const pebA = pebLetter(a.peb);
  const pebB = pebLetter(b.peb);
  if (pebA && pebB) add(pebA === pebB ? 1 : -4, pebA === pebB ? 'Même PEB' : undefined);
  if (sameAgency(a.agencyName, b.agencyName)) add(2, 'Même agence');
  const text = textSimilarity(a, b);
  if (text !== null && text >= SAME_TEXT) add(5, 'Même texte');
  else if (text !== null && text >= CLOSE_TEXT) add(2, 'Texte proche');
  if (a.source !== b.source) add(1);

  const placeKnown = address === true || (metres !== null && metres <= NEAR_METRES);
  const flatKnown =
    (a.floor != null && a.floor === b.floor) ||
    (!!a.netHabitableSurface && !!b.netHabitableSurface && Math.abs(a.netHabitableSurface - b.netHabitableSurface) <= 2) ||
    (!!boxA && boxA === boxB) ||
    (text !== null && text >= SAME_TEXT);

  return { score, reasons, different: different || !placeKnown || !flatKnown || score < MIN_SCORE };
}

function sameAddress(a: MatchListing, b: MatchListing): boolean | null {
  const numberA = leadingNumber(a.houseNumber ?? a.street);
  const numberB = leadingNumber(b.houseNumber ?? b.street);
  if (!a.street || !b.street || !numberA || !numberB) return null;
  return streetKey(a.street) === streetKey(b.street) && numberA === numberB;
}

function box(houseNumber: string | null | undefined): string | null {
  const rest = (houseNumber ?? '').trim().replace(/^(\d+)\s*[-–/]\s*\d+/, '$1').match(/^\d+\s*[a-z]?\b\s*(?:bte|bus|boite|boîte|b)?\.?\s*(\S.*)?$/i)?.[1];
  if (!rest) return null;
  const key = rest.replace(/\s/g, '').toUpperCase();
  return key === leadingNumber(houseNumber) ? null : key;
}

function leadingNumber(value: string | null | undefined): string {
  return (value ?? '').match(/\d+/)?.[0] ?? '';
}

function pebLetter(peb: string | null | undefined): string | null {
  return (peb ?? '').toUpperCase().match(/^[A-G]/)?.[0] ?? null;
}

function sameAgency(a: string | null | undefined, b: string | null | undefined): boolean {
  const ka = plain(a ?? '');
  const kb = plain(b ?? '');
  if (ka.length < 4 || kb.length < 4 || ka === 'private' || kb === 'private') return false;
  const [short, long] = ka.length <= kb.length ? [ka, kb] : [kb, ka];
  return long.startsWith(short.slice(0, Math.max(6, Math.min(short.length, 12))));
}

const shingleCache = new WeakMap<MatchListing, Set<string>>();

function shingles(listing: MatchListing): Set<string> {
  let result = shingleCache.get(listing);
  if (!result) {
    const words = plainWords(listing.description ?? '');
    result = new Set<string>();
    for (let i = 0; i + 2 < words.length; i += 1) result.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
    shingleCache.set(listing, result);
  }
  return result;
}

function textSimilarity(a: MatchListing, b: MatchListing): number | null {
  const sa = shingles(a);
  const sb = shingles(b);
  if (sa.size < 8 || sb.size < 8) return null;
  let shared = 0;
  for (const s of sa) if (sb.has(s)) shared += 1;
  return shared / (sa.size + sb.size - shared);
}
