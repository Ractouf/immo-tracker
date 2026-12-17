import { CONDITION_LABELS, HEATING_LABELS, KITCHEN_LABELS, label } from '../constants/listing-details';
import { Listing, NearbyStop, SOURCE_LABELS } from '../models/listing.model';
import { formatPrice } from '../pipes/price.pipe';

export interface PriceSpread {
  /** The other prices asked for this flat by its ads still online, cheapest first. */
  others: { price: number; site: string; url: string }[];
  min: number;
  max: number;
  /** One line for the card, e.g. "Autre annonce à 770 € (Immovlan)". */
  text: string;
  /** Every ad and its price, for a tooltip. */
  detail: string;
}

/**
 * A merged flat whose ads online don't ask the same rent (the price shown is the oldest ad's). null when they agree,
 * or when there's only one ad online.
 */
export function priceSpread(listing: Listing, locale: string): PriceSpread | null {
  const live = [listing, ...(listing.groupHistory ?? [])].filter((l) => !l.removedAt && l.price != null);
  const prices = live.map((l) => l.price!);
  if (new Set(prices).size < 2) return null;
  const others = live
    .filter((l) => l.price !== listing.price)
    .map((l) => ({ price: l.price!, site: SOURCE_LABELS[l.source], url: l.url }))
    .sort((a, b) => a.price - b.price);
  const unique = [...new Map(others.map((o) => [`${o.price}|${o.site}`, o])).values()];
  const price = (n: number) => formatPrice(n, locale);
  const text =
    unique.length === 1
      ? `Autre annonce à ${price(unique[0].price)} (${unique[0].site})`
      : `Autres annonces de ${price(unique[0].price)} à ${price(unique.at(-1)!.price)}`;
  const detail = live.map((l) => `${SOURCE_LABELS[l.source]} : ${price(l.price!)}${l === listing ? ' (prix affiché)' : ''}`).join('\n');
  return { others: unique, min: Math.min(...prices), max: Math.max(...prices), text, detail };
}

const yesNo = (value: boolean | null | undefined): string | null => (value == null ? null : value ? 'Oui' : 'Non');

export function floorLabel(floor: number | null | undefined): string | null {
  if (floor == null) return null;
  if (floor < 0) return 'Sous-sol';
  return floor === 0 ? 'Rez' : `${floor}e étage`;
}

export function availabilityLabel(listing: Listing, locale: string): string | null {
  if (listing.availableImmediately) return 'Libre de suite';
  if (!listing.availabilityDate) return null;
  return `Libre le ${new Date(listing.availabilityDate).toLocaleDateString(locale)}`;
}

/** What the charges cover, for the line under the price. Internet is only mentioned when the ad does. */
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

/** The true cost's breakdown, one line per part, for the card's tooltip. */
export function costTooltip(listing: Listing, locale: string): string {
  const cost = listing.trueCost;
  if (!cost) return '';
  const lines = cost.parts.map((p) => `${p.label} : ${formatPrice(p.amount, locale)}${p.estimated ? ' (estimé' + (p.basis ? ', ' + p.basis : '') + ')' : p.basis ? ' (' + p.basis + ')' : ''}`);
  return [...lines, `Total : ${formatPrice(cost.total, locale)}/mois`, 'Tarifs modifiables via le bouton Coûts.'].join('\n');
}

/** Short facts shown under a listing card's sizes, most useful first; unknowns are left out. */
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
  { key: 'metro', label: 'Métro' },
  { key: 'tram', label: 'Tram' },
  { key: 'bus', label: 'Bus' },
] as const;

/** The nearest stop of each mode, for the card's transit row. */
export function transitStops(listing: Listing): { label: string; stop: NearbyStop }[] {
  const transit = listing.transit;
  if (!transit) return [];
  return TRANSIT_MODES.flatMap(({ key, label }) => (transit[key] ? [{ label, stop: transit[key] }] : []));
}

/** Every detail the ad gives, for the listing's detail view. */
export function listingDetailRows(listing: Listing, locale: string): { label: string; value: string }[] {
  const price = (n: number | null | undefined) => (n == null ? null : formatPrice(n, locale));
  const surface = (has: boolean | null | undefined, m2: number | null | undefined) => (m2 ? `${m2} m²` : yesNo(has));
  const rows: [string, string | null][] = [
    ['Charges', price(listing.monthlyCharges)],
    ['Total / mois', price(listing.totalMonthlyCost)],
    ['Coût réel estimé', listing.trueCost ? `${price(listing.trueCost.total)} (${listing.trueCost.parts.map((p) => `${p.label.toLowerCase()} ${price(p.amount)}`).join(', ')})` : null],
    ['Charges selon l’annonce', listing.chargesText ?? null],
    ['Meublé', yesNo(listing.isFurnished)],
    ['Animaux', yesNo(listing.petsAllowed)],
    ['Étage', floorLabel(listing.floor)],
    ['Ascenseur', yesNo(listing.hasLift)],
    ['Chauffage', label(HEATING_LABELS, listing.heatingType)],
    ['Énergie', listing.energyConsumption == null ? null : `${listing.energyConsumption} kWh/m²/an`],
    ['Cuisine', label(KITCHEN_LABELS, listing.kitchenType)],
    ['Salles de bain', listing.bathroomCount == null ? null : String(listing.bathroomCount)],
    ['Cave', yesNo(listing.hasCellar)],
    ['Terrasse', surface(listing.hasTerrace, listing.terraceSurface)],
    ['Jardin', surface(listing.hasGarden, listing.gardenSurface)],
    ['Disponible', availabilityLabel(listing, locale)],
    ['Construit en', listing.constructionYear == null ? null : String(listing.constructionYear)],
    ['État', label(CONDITION_LABELS, listing.buildingCondition)],
  ];
  return rows.filter((row): row is [string, string] => row[1] !== null).map(([l, value]) => ({ label: l, value }));
}
