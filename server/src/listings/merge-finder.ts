import type { Listing } from './listing.model';
import { MatchResult, compareListings, summarizeConflicts } from './merge-match';
import { pairKey } from './merge-decisions.store';

/** How alike two ads' texts are, or null when unknown. */
export type TextSimilarity = (a: Listing, b: Listing) => number | null;

/**
 * Two merge groups compared through all their ads: any proof of two flats between any two of them wins, else the
 * best match counts. null when you already said they're not the same flat.
 */
export function compareGroups(a: Listing[], b: Listing[], text: TextSimilarity, notSame: Set<string>): MatchResult | null {
  let best: MatchResult | null = null;
  for (const x of a) {
    for (const y of b) {
      if (notSame.has(pairKey(x.id, y.id))) return null;
      const result = compareListings(x, y, text(x, y));
      if (result.conflicts.length) return result;
      if (!best || rank(result) > rank(best) || (rank(result) === rank(best) && result.score > best.score)) best = result;
    }
  }
  return best;
}

const rank = (result: MatchResult) => ({ same: 2, likely: 1, different: 0 })[result.verdict];

/** Within one merge group: what proves it holds several flats (empty when it looks right). */
export function groupConflicts(members: Listing[], text: TextSimilarity): string[] {
  const conflicts: string[] = [];
  for (let i = 0; i < members.length; i += 1) {
    for (let j = i + 1; j < members.length; j += 1) conflicts.push(...compareListings(members[i], members[j], text(members[i], members[j])).conflicts);
  }
  return summarizeConflicts(conflicts);
}

/** Groups by merge group, then every pair of groups worth comparing: same postal code, at least one ad online. */
export function candidateGroupPairs(all: Listing[]): [Listing[], Listing[]][] {
  const groups = new Map<string, Listing[]>();
  for (const listing of all) (groups.get(listing.groupId) ?? groups.set(listing.groupId, []).get(listing.groupId)!).push(listing);
  const byPostalCode = new Map<string, Listing[][]>();
  for (const members of groups.values()) {
    for (const code of new Set(members.map((m) => m.postalCode ?? ""))) (byPostalCode.get(code) ?? byPostalCode.set(code, []).get(code)!).push(members);
  }
  const pairs: [Listing[], Listing[]][] = [];
  const seen = new Set<string>();
  for (const list of byPostalCode.values()) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const [a, b] = [list[i], list[j]];
        if (a.every((m) => m.removedAt) && b.every((m) => m.removedAt)) continue;
        const key = pairKey(a[0].groupId, b[0].groupId);
        if (seen.has(key)) continue;
        seen.add(key);
        pairs.push([a, b]);
      }
    }
  }
  return pairs;
}
