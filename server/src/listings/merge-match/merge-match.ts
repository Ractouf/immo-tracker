import { apartmentMatcher } from './apartment-match';
import { houseMatcher } from './house-match';

export interface MatchListing {
  id: string;
  groupId: string;
  source: string;
  transaction?: 'for-sale' | 'for-rent';
  propertyType: string | null;
  subtype: string | null;
  postalCode: string | null;
  street: string | null;
  houseNumber: string | null;
  latitude: number | null;
  longitude: number | null;
  price: number | null;
  bedroomCount: number | null;
  netHabitableSurface: number | null;
  landSurface: number | null;
  floor?: number | null;
  peb: string | null;
  agencyName: string | null;
  title: string;
  description?: string | null;
  firstSeenAt: string;
  removedAt: string | null;
  splitFrom?: string[];
  groupHistory?: MatchListing[];
}

export interface MergeSuggestion<T extends MatchListing = MatchListing> {
  listing: T;
  score: number;
  reasons: string[];
}

export interface Matcher {
  autoMergeScore: number;
  suggest<T extends MatchListing>(source: T, candidates: T[]): MergeSuggestion<T>[];
  isPossible(source: MatchListing, candidate: MatchListing): boolean;
}

function matcherFor(listing: MatchListing): Matcher {
  return listing.propertyType === 'APARTMENT' ? apartmentMatcher : houseMatcher;
}

export function suggestMatches<T extends MatchListing>(source: T, candidates: T[]): MergeSuggestion<T>[] {
  return matcherFor(source).suggest(source, candidates.filter((candidate) => !knownDifferent(source, candidate)));
}

export function knownDifferent(a: MatchListing, b: MatchListing): boolean {
  const members = (l: MatchListing) => [l, ...(l.groupHistory ?? [])];
  const ids = (l: MatchListing) => members(l).map((m) => m.id);
  const apart = (l: MatchListing) => new Set(members(l).flatMap((m) => m.splitFrom ?? []));
  const apartFromA = apart(a);
  const apartFromB = apart(b);
  return ids(b).some((id) => apartFromA.has(id)) || ids(a).some((id) => apartFromB.has(id));
}

export function isPossibleMatch(source: MatchListing, candidate: MatchListing): boolean {
  return matcherFor(source).isPossible(source, candidate);
}

export function isOtherProperty(source: MatchListing, candidate: MatchListing): boolean {
  return candidate.groupId !== source.groupId;
}

export function autoMergeTarget<T extends MatchListing>(source: T, candidates: T[]): T | null {
  const best = suggestMatches(source, candidates.filter((candidate) => candidate.source !== source.source && !candidate.removedAt))[0];
  return best && best.score >= matcherFor(source).autoMergeScore ? best.listing : null;
}
