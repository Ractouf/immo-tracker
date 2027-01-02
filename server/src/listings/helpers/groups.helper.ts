import type { Listing } from '../listing.type';
import { groupAnswers } from './answers.helper';
import { autoMergeTarget } from '../merge-match/merge-match';
import { OPEN_STAGES } from '../../common/shared/visit-rules.helper';

const STATUS_STRENGTH: Record<Listing['status'], number> = { oui: 3, peutetre: 2, non: 1, pending: 0 };

export function mergeGroups(all: Listing[], keepGroupId: string, mergeGroupId: string): void {
  for (const member of all) if (member.groupId === mergeGroupId) member.groupId = keepGroupId;
  const members = all.filter((m) => m.groupId === keepGroupId);
  const winner = strongestChoice(members);
  const answers = groupAnswers(members);
  for (const member of members) member.answers = { ...answers };
  for (const member of members.filter((m) => !m.removedAt)) {
    member.status = winner.status;
    member.toVisit = winner.toVisit;
    member.visit = winner.visit ? structuredClone(winner.visit) : winner.visit;
    member.ownerNote = winner.ownerNote ?? members.find((m) => m.ownerNote)?.ownerNote ?? null;
    member.reviewedAt = winner.reviewedAt ?? null;
  }
}

export function markDifferent(all: Listing[], a: Listing, b: Listing): void {
  const membersA = all.filter((l) => l.groupId === a.groupId);
  const membersB = all.filter((l) => l.groupId === b.groupId);
  for (const [members, others] of [[membersA, membersB], [membersB, membersA]]) {
    for (const member of members) member.splitFrom = [...new Set([...(member.splitFrom ?? []), ...others.map((o) => o.id)])];
  }
}

export function splitFromGroup(all: Listing[], listing: Listing): void {
  const others = all.filter((l) => l !== listing && l.groupId === listing.groupId);
  if (listing.groupId === listing.id) for (const member of others) member.groupId = others[0].id;
  listing.groupId = listing.id;
  listing.splitFrom = [...new Set([...(listing.splitFrom ?? []), ...others.map((o) => o.id)])];
}

export function autoMergeAll(all: Listing[]): number {
  const byId = new Map(all.map((l) => [l.id, l]));
  const groupSize = new Map<string, number>();
  for (const l of all) groupSize.set(l.groupId, (groupSize.get(l.groupId) ?? 0) + 1);
  const splitPartners = new Map<string, string[]>();
  for (const l of all) {
    for (const other of l.splitFrom ?? []) {
      splitPartners.set(l.id, [...(splitPartners.get(l.id) ?? []), other]);
      splitPartners.set(other, [...(splitPartners.get(other) ?? []), l.id]);
    }
  }

  const toSort = all.filter((l) => !l.removedAt && l.status === 'pending');
  let merged = 0;
  for (const listing of toSort) {
    if (groupSize.get(listing.groupId) !== 1) continue;
    const splitGroups = new Set((splitPartners.get(listing.id) ?? []).map((id) => byId.get(id)?.groupId));
    const target = autoMergeTarget(listing, toSort.filter((other) => other.groupId !== listing.groupId && !splitGroups.has(other.groupId)));
    if (!target) continue;
    groupSize.set(target.groupId, groupSize.get(target.groupId)! + 1);
    groupSize.delete(listing.groupId);
    mergeGroups(all, target.groupId, listing.groupId);
    merged += 1;
  }
  return merged;
}

function strongestChoice(members: Listing[]): Listing {
  const strength = (l: Listing) => (l.visit && OPEN_STAGES.has(l.visit.stage) ? 10 : 0) + STATUS_STRENGTH[l.status] + (l.removedAt ? 0 : 0.5);
  return [...members].sort((a, b) => strength(b) - strength(a))[0];
}
