import type { MatchListing } from './merge-match';

export const plainWords = (text: string): string[] =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

export const plain = (text: string): string => plainWords(text).join('');

export function streetKey(street: string | null | undefined): string {
  return plain((street ?? '').split(/\s[-–/]\s/)[0].replace(/\b\d+\s*[a-z]?\s*$/i, ''));
}

export function metresBetween(a: MatchListing, b: MatchListing): number | null {
  if (a.latitude == null || a.longitude == null || b.latitude == null || b.longitude == null) return null;
  const toRad = Math.PI / 180;
  const x = (b.longitude - a.longitude) * toRad * Math.cos(((a.latitude + b.latitude) / 2) * toRad);
  const y = (b.latitude - a.latitude) * toRad;
  return 6371000 * Math.hypot(x, y);
}

export function relativeGap(a: number | null, b: number | null): number | null {
  if (!a || !b) return null;
  if (a === b) return 0;
  return Math.abs(a - b) / Math.max(a, b);
}
