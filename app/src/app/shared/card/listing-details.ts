import { HEATING_LABELS, label } from '../constants/listing-details';
import { Listing, NearbyStop } from '../models/listing.model';
import { formatDate } from '@angular/common';
import { DATE_FORMATS } from '../constants/date-formats';
import { formatMinutes } from '../pipes/minutes.pipe';
import { formatPrice } from '../pipes/price.pipe';

export interface PriceSpread {
  others: { price: number; site: string; url: string }[];
  min: number;
  max: number;
  text: string;
  detail: string;
}

export function priceSpread(listing: Listing, locale: string, siteLabel: (source: string) => string): PriceSpread | null {
  const live = [listing, ...(listing.groupHistory ?? [])].filter((l) => !l.removedAt && l.price != null);
  const prices = live.map((l) => l.price!);
  if (new Set(prices).size < 2) return null;
  const others = live
    .filter((l) => l.price !== listing.price)
    .map((l) => ({ price: l.price!, site: siteLabel(l.source), url: l.url }))
    .sort((a, b) => a.price - b.price);
  const unique = [...new Map(others.map((o) => [`${o.price}|${o.site}`, o])).values()];
  const price = (n: number) => formatPrice(n, locale);
  const text =
    unique.length === 1
      ? `Autre annonce à ${price(unique[0].price)} (${unique[0].site})`
      : `Autres annonces de ${price(unique[0].price)} à ${price(unique.at(-1)!.price)}`;
  const detail = live.map((l) => `${siteLabel(l.source)} : ${price(l.price!)}${l === listing ? ' (prix affiché)' : ''}`).join('\n');
  return { others: unique, min: Math.min(...prices), max: Math.max(...prices), text, detail };
}

export function floorLabel(floor: number | null | undefined): string | null {
  if (floor == null) return null;
  if (floor < 0) return 'Sous-sol';
  return floor === 0 ? 'Rez' : `${floor}e étage`;
}

export function availabilityLabel(listing: Listing, locale: string): string | null {
  if (listing.availableImmediately) return 'Libre de suite';
  if (!listing.availabilityDate) return null;
  return `Libre le ${formatDate(listing.availabilityDate, DATE_FORMATS.full, locale)}`;
}

export function chargesCover(listing: Listing): { included: string[]; onTop: string[]; unknown: string[] } {
  const utilities: [string, boolean | null | undefined][] = [
    ['eau', listing.waterIncluded],
    ['chauffage', listing.heatingIncluded],
    ['électricité', listing.electricityIncluded],
    ['internet', listing.internetIncluded],
  ];
  const pick = (wanted: boolean) => utilities.filter(([, value]) => value === wanted).map(([name]) => name);
  return { included: pick(true), onTop: pick(false), unknown: utilities.filter(([name, value]) => value == null && name !== 'internet').map(([name]) => name) };
}

export function costTooltip(listing: Listing, locale: string): string {
  const cost = listing.trueCost;
  if (!cost) return '';
  const lines = cost.parts.map((p) => `${p.label} : ${formatPrice(p.amount, locale)}${p.estimated ? ' (estimé' + (p.basis ? ', ' + p.basis : '') + ')' : p.basis ? ' (' + p.basis + ')' : ''}`);
  return [...lines, `Total : ${formatPrice(cost.total, locale)}/mois`].join('\n');
}

export function listingTags(listing: Listing, locale: string): string[] {
  return [
    floorLabel(listing.floor),
    listing.hasLift ? 'Ascenseur' : null,
    listing.hasTerrace ? 'Terrasse' : null,
    listing.hasGarden ? 'Jardin' : null,
    listing.hasCellar ? 'Cave' : null,
    listing.isFurnished ? 'Meublé' : null,
    label(HEATING_LABELS, listing.heatingType),
    availabilityLabel(listing, locale),
  ].filter((tag): tag is string => !!tag);
}

export const TRANSIT_MODES = [
  { key: 'metro', label: 'Métro', icon: 'train-subway' },
  { key: 'tram', label: 'Tram', icon: 'train-tram' },
  { key: 'bus', label: 'Bus', icon: 'bus' },
] as const;

export const STOP_CHIP_CLASS = 'inline-flex w-max items-center gap-1 rounded-md bg-white py-0.5 pr-1.5 pl-1 text-xs text-gray-600 ring-1';

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function stopChipContent(icon: string, stop: NearbyStop, withMinutes = true): string {
  const lines = stop.lines
    .slice(0, 3)
    .map((line) => `<span class="rounded px-1 font-semibold" style="background:#${line.color ?? 'e5e7eb'};color:#${line.textColor ?? '374151'}">${escapeHtml(line.ref)}</span>`)
    .join('');
  const more = stop.lines.length > 3 ? `<span class="text-gray-400">+${stop.lines.length - 3}</span>` : '';
  const minutes = withMinutes ? `<span class="text-gray-500">${formatMinutes(stop.walkMinutes)}</span>` : '';
  return `<i class="fas fa-fw fa-${icon}"></i>${lines}${more}${minutes}`;
}

export function transitStops(listing: Listing): { label: string; icon: string; stop: NearbyStop }[] {
  const transit = listing.transit;
  if (!transit) return [];
  return TRANSIT_MODES.flatMap(({ key, label, icon }) => (transit[key] ? [{ label, icon, stop: transit[key] }] : []));
}

