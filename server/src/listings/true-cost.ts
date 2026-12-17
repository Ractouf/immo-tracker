import type { CostPart, CostSettings, Listing, TrueCost } from './listing.model';

/**
 * Starting values, all editable in the app ("Coûts"). Brussels, one person, end of 2026: rough figures to
 * compare flats with each other, not a bill. Replace them with your own contracts' numbers when you have them.
 */
export const DEFAULT_COST_SETTINGS: CostSettings = {
  gasPricePerKwh: 0.09,
  electricityPricePerKwh: 0.32,
  electricityPerMonth: 50,
  waterPerMonth: 20,
  internetPerMonth: 40,
  chargesWhenUnknown: 50,
  // PEB figures are computed for standard use; real use is usually lower, more so in poorly rated flats.
  usageFactor: 0.8,
  surfaceWhenUnknown: 40,
};

/**
 * Brussels PEB classes, primary energy per m² per year: the middle of each class, used when the ad gives the
 * class but not the figure. A ≤ 45, B 46–95, C 96–150, D 151–210, E 211–275, F 276–345, G > 345.
 */
const PEB_MIDPOINT: Record<string, number> = { 'A++': 0, 'A+': 20, A: 30, B: 70, C: 123, D: 180, E: 243, F: 310, G: 400 };
/** No PEB at all: assume an average Brussels flat. */
const UNKNOWN_PEB = PEB_MIDPOINT.D;
/** Electric heating's primary energy counts each kWh 2.5 times: the bill doesn't. */
const ELECTRIC_PRIMARY_FACTOR = 2.5;

const round = (n: number) => Math.round(n);

const SOURCE_NAMES: Record<string, string> = { immoweb: 'Immoweb', immovlan: 'Immovlan' };

/** What an ad says about its charges; the rest of the flat's data comes from the merged listing. */
const CHARGE_FIELDS = ['monthlyCharges', 'chargesText', 'heatingIncluded', 'waterIncluded', 'electricityIncluded', 'internetIncluded'] as const;

/**
 * The site's charges field, or null when it doesn't say: a 0 the ad's own text contradicts ("+ provision de 150 €")
 * is a form left empty, not charges-free.
 */
function chargesField(ad: Pick<Listing, 'monthlyCharges' | 'chargesText'>): number | null {
  if (ad.monthlyCharges !== 0) return ad.monthlyCharges ?? null;
  const fromText = chargesFromText(ad.chargesText);
  return fromText && !fromText.inRent && fromText.amount > 0 ? null : 0;
}

/** The charges an ad itself states (0 when they're in the rent), or null when it doesn't say. */
function statedCharges(ad: Pick<Listing, 'monthlyCharges' | 'chargesText'>): number | null {
  const field = chargesField(ad);
  if (field != null) return field;
  const fromText = chargesFromText(ad.chargesText);
  return fromText ? (fromText.inRent ? 0 : fromText.amount) : null;
}

/**
 * The ad the flat is cheapest through, rent plus charges. An ad that doesn't state its charges is counted with the
 * shown listing's, and so is one that only has them in its text when the listing has a real figure: reading the text
 * can miss part of them ("40 € de communs" then "180 € de consommations"). The shown listing wins a tie.
 */
export function cheapestAd(listing: Listing, otherAds: Listing[]): Listing {
  const fallback = statedCharges(listing) ?? 0;
  const shownField = chargesField(listing);
  const charges = (ad: Listing) => chargesField(ad) ?? (shownField != null ? shownField : statedCharges(ad)) ?? fallback;
  const monthly = (ad: Listing) => ad.price! + charges(ad);
  return otherAds.filter((ad) => ad.price != null).reduce((best, ad) => (monthly(ad) < monthly(best) ? ad : best), listing);
}

/**
 * Rent plus charges plus an estimate of every bill the charges don't cover. null for sales and when the rent is unknown.
 * @param otherAds the flat's other ads still online (merged duplicates): when one is cheaper, rent plus charges, its rent
 * and what it says about charges are counted, since that's what the flat can be had for.
 */
export function trueCost(listing: Listing, settings: CostSettings, otherAds: Listing[] = []): TrueCost | null {
  if (listing.transaction !== 'for-rent' || listing.price === null) return null;
  const ad = cheapestAd(listing, otherAds);
  const parts: CostPart[] = [{ label: 'Loyer', amount: listing.price, estimated: false }];
  if (ad !== listing) {
    const stated = Object.fromEntries(CHARGE_FIELDS.map((key) => [key, ad[key]]).filter(([, value]) => value != null));
    const site = SOURCE_NAMES[ad.source] ?? ad.source;
    parts[0] =
      ad.price === listing.price
        ? { label: 'Loyer', amount: ad.price!, estimated: false, basis: `charges de l’annonce ${site}, plus basses à loyer égal` }
        : {
            label: 'Loyer (annonce la moins chère)',
            amount: ad.price!,
            estimated: false,
            basis: `loyer et charges de l’annonce ${site} à ${ad.price} €, au lieu de ${listing.price} €`,
          };
    listing = { ...listing, ...stated, price: ad.price };
  }

  const field = chargesField(listing);
  const fromText = field == null ? chargesFromText(listing.chargesText) : null;
  if (field != null) parts.push({ label: 'Charges', amount: field, estimated: false });
  else if (fromText?.inRent) parts.push({ label: 'Charges (comprises dans le loyer)', amount: 0, estimated: false });
  else if (fromText) parts.push({ label: 'Charges (lues dans le texte)', amount: fromText.amount, estimated: false });
  else parts.push({ label: 'Charges (non indiquées)', amount: settings.chargesWhenUnknown, estimated: true });

  // Only what the ad says is included is left out: "not said" is counted, to be safe.
  if (listing.heatingIncluded !== true) parts.push(heating(listing, settings));
  if (listing.electricityIncluded !== true) parts.push({ label: 'Électricité', amount: settings.electricityPerMonth, estimated: true });
  if (listing.waterIncluded !== true) parts.push({ label: 'Eau', amount: settings.waterPerMonth, estimated: true });
  if (listing.internetIncluded !== true) parts.push({ label: 'Internet', amount: settings.internetPerMonth, estimated: true });

  return {
    total: round(parts.reduce((sum, p) => sum + p.amount, 0)),
    estimated: round(parts.filter((p) => p.estimated).reduce((sum, p) => sum + p.amount, 0)),
    parts: parts.map((p) => ({ ...p, amount: round(p.amount) })),
  };
}

function heating(listing: Listing, settings: CostSettings): CostPart {
  const peb = listing.peb?.toUpperCase().replace(/[^A-G+]/g, '').replace(/^([A-G])\+$/, '$1') ?? '';
  const perSqm = listing.energyConsumption ?? PEB_MIDPOINT[peb] ?? UNKNOWN_PEB;
  const surface = listing.netHabitableSurface || settings.surfaceWhenUnknown;
  const electric = listing.heatingType === 'ELECTRIC';
  const kwhPerYear = ((perSqm * surface) / (electric ? ELECTRIC_PRIMARY_FACTOR : 1)) * settings.usageFactor;
  const price = electric ? settings.electricityPricePerKwh : settings.gasPricePerKwh;
  const guesses = [
    listing.energyConsumption == null && (PEB_MIDPOINT[peb] === undefined ? 'PEB inconnu' : `milieu de la classe ${peb}`),
    !listing.netHabitableSurface && `${settings.surfaceWhenUnknown} m² supposés`,
  ].filter(Boolean);
  return {
    label: `Chauffage et eau chaude${electric ? ' (électrique)' : ''}`,
    amount: (kwhPerYear * price) / 12,
    estimated: true,
    basis: `${round(perSqm)} kWh/m²/an × ${surface} m²${guesses.length ? ` (${guesses.join(', ')})` : ''}`,
  };
}

/** Keeps only valid numbers from a saved or sent settings object, falling back to the defaults. */
export function parseCostSettings(value: unknown): CostSettings {
  const input = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(DEFAULT_COST_SETTINGS).map(([key, fallback]) => {
      const n = input[key];
      return [key, typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : fallback];
    }),
  ) as unknown as CostSettings;
}

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * The charges amount when only the ad's text gives it: "Charges : 75 €/mois", "+ 100 € de charges".
 * `inRent` when the rent already includes them ("775 € charges comprises, dont 70 €", "990 € tout compris").
 */
/** Where a match's amount ends in the text, to tell two readings of one amount from two amounts. */
const amountEnd = (match: RegExpMatchArray, value: string) => match.index! + match[0].lastIndexOf(value) + value.length;

/**
 * A list that goes on from the charges amount, each with what it's for: "15 € pour la chaudière, 30 € pour les communs
 * et 20 € pour l'eau". Only amounts followed by "pour", so "…, 900 € de loyer" or "pour le loyer" never join in.
 */
function chainedAmounts(t: string, from: number, amount: string): { value: string; end: number }[] {
  const link = new RegExp(
    String.raw`^ ?(?:€|eur\b|euros?\b)(?: ?\/ ?mois)? pour [^.\d€]{0,60}?(?:,| et) ?${amount}(?=(?: ?\/ ?mois)? pour (?!(?:le )?loyer|la garantie|la caution))`,
  );
  const found: { value: string; end: number }[] = [];
  for (let at = from, m = t.slice(at).match(link); m; m = t.slice(at).match(link)) {
    at += m[0].lastIndexOf(m[1]) + m[1].length;
    found.push({ value: m[1], end: at });
  }
  return found;
}

export function chargesFromText(text: string | null | undefined): { amount: number; inRent: boolean } | null {
  if (!text) return null;
  const t = plain(text).replace(/\s+/g, ' ');
  const inRent = /charges comprises|tout compris|\bcc\b|charges incluses|loyer [^.]{0,30}comprend (?:les|toutes les) charges/.test(t);
  const amount = String.raw`(\d{1,3}(?:[.,]\d{1,2})?) ?(?:€|eur\b|euros?\b)`;
  const candidates = [
    // "Charges : 75 €", "Charges of 175 €", "provision de charges de 140€", not "charges comprises : 930 €".
    ...[...t.matchAll(new RegExp(String.raw`(?:charges?|provisions?|forfait)\b([^\d€.]{0,40}?)${amount}`, 'g'))]
      .filter((m) => !/compris|hors|par (?:chambre|personne|occupant)|supplement/.test(m[1]))
      .map((m) => ({ index: m.index, value: m[2], end: amountEnd(m, m[2]) })),
    // "+ 100 € de charges", "125 € de provisions de charges", "200 €/mois de charges".
    ...[...t.matchAll(new RegExp(String.raw`${amount}(?: ?\/ ?mois)? (?:de |pour )?(?:provisions? (?:de |pour )?)?(?:charges|provisions)`, 'g'))].map((m) => ({ index: m.index, value: m[1], end: amountEnd(m, m[1]) })),
  ].sort((a, b) => a.index - b.index);
  // "175 €/mois par chambre" is a shared-housing price, not this flat's charges.
  const perPerson = (index: number) => /^[^.]{0,30}?par (?:chambre|personne|occupant)/.test(t.slice(index, index + 50).replace(/^[^€a-z]*(?:€|eur\w*)/, ''));
  const toNumber = (value: string) => Number(value.replace(',', '.'));
  const first = candidates.filter((c) => !perPerson(c.index + c.value.length)).find((c) => toNumber(c.value) >= 5 && toNumber(c.value) <= 600);
  if (first !== undefined) {
    // What comes on top of those charges, said apart: "Charges : 40 €/mois … Consommations : 180 €/mois",
    // "Provision pour l'eau : 50 €/mois + 10 €/mois pour les communs".
    // Before or after them, but never the same amount twice: "provision pour la consommation d'eau = 20 €" is one.
    const extras = [
      ...[...t.matchAll(new RegExp(String.raw`consommations?\b([^\d€.]{0,25}?)${amount}`, 'g'))]
        .filter((m) => !/compris|inclu|dont/.test(m[1]))
        .map((m) => ({ value: m[2], end: amountEnd(m, m[2]) })),
      ...[...t.matchAll(new RegExp(String.raw`\+ ?${amount}(?: ?\/ ?mois)? (?:pour|de) (?:les )?(?:parties |charges )?commun`, 'g'))].map((m) => ({
        value: m[1],
        end: amountEnd(m, m[1]),
      })),
      ...chainedAmounts(t, first.end, amount),
    ]
      .filter((m, i, all) => m.end !== first.end && all.findIndex((o) => o.end === m.end) === i)
      .map((m) => toNumber(m.value))
      .filter((n) => n >= 5 && n <= 600);
    return { amount: toNumber(first.value) + extras.reduce((sum, n) => sum + n, 0), inRent };
  }
  return inRent ? { amount: 0, inRent } : null;
}
