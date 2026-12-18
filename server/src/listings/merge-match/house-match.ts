import type { MatchListing, Matcher, MergeSuggestion } from './merge-match';
import { metresBetween, plainWords, relativeGap, streetKey } from './match-utils';

const MIN_SCORE = 7;
const MAX_SUGGESTIONS = 3;
const NEAR_METRES = 150;
const MAX_PRICE_DROP = 0.2;
const RELISTED_DAYS = 45;
const DAY = 24 * 60 * 60 * 1000;
const GENERIC_WORDS = new Set(['sans', 'titre', 'house', 'maison', 'huis', 'woning', 'sale', 'vendre', 'with', 'avec', 'pour', 'property', 'investment', 'building', 'brussels', 'bruxelles', 'brussel']);

export const houseMatcher: Matcher = {
  autoMergeScore: 28,
  suggest(source, candidates) {
    return candidates
      .filter((candidate) => houseMatcher.isPossible(source, candidate))
      .filter((candidate) => sameAddress(source, candidate) || (metresBetween(source, candidate) ?? 0) <= NEAR_METRES)
      .filter((candidate) => sameAddress(source, candidate) || priceDrop(source, candidate) <= MAX_PRICE_DROP)
      .filter((candidate) => sameAddress(source, candidate) || !source.bedroomCount || !candidate.bedroomCount || source.bedroomCount === candidate.bedroomCount)
      .map((candidate) => score(source, candidate))
      .filter((suggestion) => suggestion.score >= MIN_SCORE)
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_SUGGESTIONS);
  },

  isPossible(source, candidate) {
    if (candidate.postalCode !== source.postalCode || candidate.transaction !== source.transaction) return false;
    if (source.price === null || candidate.price === null || sameAddress(source, candidate)) return true;
    const [earlier, later] = byFirstSeen(source, candidate);
    return later.price! <= earlier.price!;
  },
};

function score<T extends MatchListing>(source: T, candidate: T): MergeSuggestion<T> {
  let points = 0;
  const reasons: string[] = [];
  const add = (value: number, reason?: string) => {
    points += value;
    if (reason) reasons.push(reason);
  };

  const surfaceGap = relativeGap(source.netHabitableSurface, candidate.netHabitableSurface);
  if (surfaceGap === 0) add(6, 'Même surface');
  else if (surfaceGap !== null && surfaceGap <= 0.05) add(3, 'Surface proche');
  else if (surfaceGap !== null && surfaceGap > 0.15) add(-4);

  const landGap = relativeGap(source.landSurface, candidate.landSurface);
  if (landGap === 0) add(5, 'Même terrain');
  else if (landGap !== null && landGap <= 0.05) add(2, 'Terrain proche');
  else if (landGap !== null && landGap > 0.25) add(-2);

  if (source.bedroomCount && source.bedroomCount === candidate.bedroomCount) add(1, 'Mêmes chambres');

  if (sameAddress(source, candidate)) add(20, 'Même adresse');
  else if (metresBetween(source, candidate) !== null) add(1, 'Adresse proche');

  if (source.subtype && candidate.subtype) add(source.subtype === candidate.subtype ? 1 : -2);
  if (source.peb && candidate.peb) add(source.peb === candidate.peb ? 1 : -3, source.peb === candidate.peb ? 'Même PEB' : undefined);
  if (source.agencyName && source.agencyName.trim().toLowerCase() === candidate.agencyName?.trim().toLowerCase()) add(3, 'Même agence');
  if (similarTitles(source.title, candidate.title)) add(2, 'Titre similaire');
  if (relisted(source, candidate)) add(1, 'Remise en ligne');

  return { listing: candidate, score: points, reasons };
}

function sameAddress(a: MatchListing, b: MatchListing): boolean {
  const numberA = houseNumber(a);
  const numberB = houseNumber(b);
  if (numberA && numberA === numberB && a.postalCode === b.postalCode && streetKey(a.street) && streetKey(a.street) === streetKey(b.street)) return true;
  const distance = metresBetween(a, b);
  return distance !== null && distance <= 30 && (!numberA || !numberB || numberA === numberB);
}

function houseNumber(listing: MatchListing): string | null {
  const raw = listing.houseNumber ?? listing.street?.match(/\b(\d+\s*[a-z]?)\s*$/i)?.[1] ?? null;
  return raw ? raw.replace(/\s/g, '').toLowerCase() : null;
}

function byFirstSeen(a: MatchListing, b: MatchListing): [MatchListing, MatchListing] {
  return b.firstSeenAt <= a.firstSeenAt ? [b, a] : [a, b];
}

function priceDrop(a: MatchListing, b: MatchListing): number {
  const [earlier, later] = byFirstSeen(b, a);
  return earlier.price && later.price !== null ? 1 - later.price / earlier.price : 0;
}

function relisted(a: MatchListing, b: MatchListing): boolean {
  const [earlier, later] = byFirstSeen(a, b);
  return !!earlier.removedAt && Math.abs(Date.parse(later.firstSeenAt) - Date.parse(earlier.removedAt)) <= RELISTED_DAYS * DAY;
}

function similarTitles(a: string, b: string): boolean {
  const words = (title: string) => new Set(plainWords(title).filter((w) => w.length >= 4 && !GENERIC_WORDS.has(w)));
  const wa = words(a);
  const wb = words(b);
  const shared = [...wa].filter((w) => wb.has(w)).length;
  return shared >= 2 && shared / (wa.size + wb.size - shared) >= 0.4;
}
