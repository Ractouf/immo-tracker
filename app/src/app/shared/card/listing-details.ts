import { ListingField, fieldApplies } from '@common/listing-fields.helper';
import { HEATING_LABELS, label } from '../constants/listing-details';
import { CommuteMode, Listing, NearbyShop, NearbyStop } from '../models/listing.model';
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

const PUBLIC_SALE_STATUS_LABELS: Record<string, string> = {
  ENDED: 'Terminée',
  SOLD: 'Vendue',
  WITHDRAWN: 'Retirée',
};

export function publicSaleLabel(listing: Listing): string | null {
  const sale = listing.publicSale;
  if (!sale) return null;
  if (sale.status && PUBLIC_SALE_STATUS_LABELS[sale.status]) return PUBLIC_SALE_STATUS_LABELS[sale.status];
  const now = new Date().toISOString();
  if (sale.startAt && now < sale.startAt) return 'À venir';
  if (sale.endAt && now < sale.endAt) return 'En cours';
  if (sale.endAt) return 'Prix final en attente';
  return 'Dates inconnues';
}

const FLAG_LABELS: Record<string, string> = {
  under_option: 'Sous option',
  sold: 'Vendu',
  new: 'Nouveau',
};

export function flagLabel(listing: Listing): string | null {
  return listing.flagMain ? FLAG_LABELS[listing.flagMain] ?? listing.flagMain : null;
}

export function publicSalePrice(listing: Listing): { value: number; label: string } | null {
  const sale = listing.publicSale;
  if (sale?.finalPrice != null) return { value: sale.finalPrice, label: 'Prix final' };
  if (sale?.currentPrice != null && publicSaleLabel(listing) === 'En cours') return { value: sale.currentPrice, label: 'Offre actuelle' };
  return null;
}

export function listingTags(listing: Listing, locale: string): string[] {
  const applies = (field: ListingField) => fieldApplies(field, listing);
  return [
    applies('floor') ? floorLabel(listing.floor) : null,
    applies('hasLift') && listing.hasLift ? 'Ascenseur' : null,
    listing.hasTerrace ? 'Terrasse' : null,
    listing.hasGarden ? 'Jardin' : null,
    listing.hasCellar ? 'Cave' : null,
    applies('isFurnished') && listing.isFurnished ? 'Meublé' : null,
    !applies('hasLaundry') || listing.answers?.hasLaundry === undefined ? null : listing.answers.hasLaundry ? 'Machine à laver' : 'Pas de machine à laver',
    label(HEATING_LABELS, listing.heatingType),
    applies('availabilityDate') ? availabilityLabel(listing, locale) : null,
  ].filter((tag): tag is string => !!tag);
}

export const TRANSIT_MODES = [
  { key: 'metro', label: 'Métro', icon: 'train-subway' },
  { key: 'tram', label: 'Tram', icon: 'train-tram' },
  { key: 'bus', label: 'Bus', icon: 'bus' },
  { key: 'train', label: 'Train', icon: 'train' },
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
  return `${icon ? `<i class="fas fa-fw fa-${icon}"></i>` : ''}${lines}${more}${minutes}`;
}

const SUPERMARKET_COLORS: Record<string, { color: string; textColor: string }> = {
  Colruyt: { color: 'f37021', textColor: 'ffffff' },
  Okay: { color: 'e4002b', textColor: 'ffffff' },
  'Louis Delhaize': { color: '0072bc', textColor: 'ffffff' },
  Delhaize: { color: 'e2001a', textColor: 'ffffff' },
  Carrefour: { color: '004e9f', textColor: 'ffffff' },
  Aldi: { color: '00005f', textColor: 'ffffff' },
  Lidl: { color: '0050aa', textColor: 'fff000' },
  Spar: { color: '008f3c', textColor: 'ffffff' },
  Intermarché: { color: 'e2001a', textColor: 'ffffff' },
  'Bio-Planet': { color: '7ab51d', textColor: 'ffffff' },
  'Albert Heijn': { color: '00a0e2', textColor: 'ffffff' },
  Match: { color: 'e30613', textColor: 'ffffff' },
  Cora: { color: 'e2001a', textColor: 'ffffff' },
  Jumbo: { color: 'ffd100', textColor: '1f2937' },
  Färm: { color: '2f6f3e', textColor: 'ffffff' },
};

export const stopRoute = (id: string) => `stop:${id}`;

export const tripRoute = (destinationId: string, mode: CommuteMode) => `trip:${destinationId}:${mode}`;

export type NearbyPanel = 'transport' | 'trips' | 'shops';

export const NEARBY_PANELS: { id: NearbyPanel; label: string }[] = [
  { id: 'transport', label: 'Transports' },
  { id: 'trips', label: 'Trajets' },
  { id: 'shops', label: 'Commerces' },
];

export function availablePanels(listing: Listing): NearbyPanel[] {
  const has: Record<NearbyPanel, boolean> = { transport: transitStops(listing).length > 0, trips: !!listing.commute?.length, shops: nearbyShops(listing).length > 0 };
  return NEARBY_PANELS.map((p) => p.id).filter((id) => has[id]);
}

export function resolvePanel(listing: Listing, panel: NearbyPanel): NearbyPanel | null {
  const available = availablePanels(listing);
  return available.includes(panel) ? panel : (available[0] ?? null);
}

export function panelOfRoute(route: string): NearbyPanel {
  if (route.startsWith('trip:')) return 'trips';
  return TRANSIT_MODES.some(({ key }) => route === stopRoute(key)) ? 'transport' : 'shops';
}

export type NearbyPlace = { id: string; label: string; icon: string; stop: NearbyStop };

export function nearbyShops(listing: Listing): NearbyPlace[] {
  const shops = listing.shops;
  if (!shops) return [];
  const supermarkets = (shops.supermarkets ?? []).map((shop, index) => ({
    id: `supermarket-${index}`,
    label: shop.brand ?? 'Supermarché',
    icon: shop.brand ? '' : 'cart-shopping',
    stop: { ...shop, lines: shop.brand ? [{ ref: shop.brand, ...(SUPERMARKET_COLORS[shop.brand] ?? { color: null, textColor: null }) }] : [] },
  }));
  const single = (id: string, label: string, icon: string, shop: NearbyShop | null | undefined): NearbyPlace[] => (shop ? [{ id, label, icon, stop: { ...shop, lines: [] } }] : []);
  return [...supermarkets, ...single('bakery', 'Boulangerie', 'bread-slice', shops.bakery), ...single('butcher', 'Boucherie', 'drumstick-bite', shops.butcher)];
}

export function nearbyPlaces(listing: Listing): NearbyPlace[] {
  return [...transitStops(listing), ...nearbyShops(listing)];
}

export function panelPlaces(listing: Listing, panel: NearbyPanel | null): NearbyPlace[] {
  return panel === 'transport' ? transitStops(listing) : panel === 'shops' ? nearbyShops(listing) : [];
}

export function transitStops(listing: Listing): NearbyPlace[] {
  const transit = listing.transit;
  if (!transit) return [];
  return TRANSIT_MODES.flatMap(({ key, label, icon }) => (transit[key] ? [{ id: key, label, icon, stop: transit[key] }] : []));
}

