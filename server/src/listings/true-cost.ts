import type { CostPart, CostSettings, Listing, TrueCost } from './listing.model';

export const DEFAULT_COST_SETTINGS: CostSettings = {
  gasPricePerKwh: 0.09,
  electricityPricePerKwh: 0.32,
  electricityPerMonth: 50,
  waterPerMonth: 20,
  internetPerMonth: 40,
  chargesWhenUnknown: 50,
  usageFactor: 0.8,
  surfaceWhenUnknown: 40,
};

const PEB_MIDPOINT: Record<string, number> = { 'A++': 0, 'A+': 20, A: 30, B: 70, C: 123, D: 180, E: 243, F: 310, G: 400 };
const UNKNOWN_PEB = PEB_MIDPOINT.D;
const ELECTRIC_PRIMARY_FACTOR = 2.5;

const round = (n: number) => Math.round(n);

const CHARGE_FIELDS = ['monthlyCharges', 'chargesText', 'heatingIncluded', 'waterIncluded', 'electricityIncluded', 'internetIncluded'] as const;

function chargesField(listing: Pick<Listing, 'monthlyCharges' | 'chargesText'>): number | null {
  if (listing.monthlyCharges !== 0) return listing.monthlyCharges ?? null;
  const fromText = chargesFromText(listing.chargesText);
  return fromText && !fromText.inRent && fromText.amount > 0 ? null : 0;
}

function statedCharges(listing: Pick<Listing, 'monthlyCharges' | 'chargesText'>): number | null {
  const field = chargesField(listing);
  if (field != null) return field;
  const fromText = chargesFromText(listing.chargesText);
  return fromText ? (fromText.inRent ? 0 : fromText.amount) : null;
}

export function cheapestListing(listing: Listing, otherListings: Listing[]): Listing {
  const fallback = statedCharges(listing) ?? 0;
  const shownField = chargesField(listing);
  const charges = (other: Listing) => chargesField(other) ?? (shownField != null ? shownField : statedCharges(other)) ?? fallback;
  const monthly = (other: Listing) => other.price! + charges(other);
  return otherListings.filter((other) => other.price != null).reduce((best, other) => (monthly(other) < monthly(best) ? other : best), listing);
}

export function trueCost(listing: Listing, settings: CostSettings, otherListings: Listing[] = [], siteLabel: (source: string) => string = (source) => source): TrueCost | null {
  if (listing.transaction !== 'for-rent' || listing.price === null) return null;
  const cheapest = cheapestListing(listing, otherListings);
  const parts: CostPart[] = [{ label: 'Loyer', amount: listing.price, estimated: false }];
  if (cheapest !== listing) {
    const stated = Object.fromEntries(CHARGE_FIELDS.map((key) => [key, cheapest[key]]).filter(([, value]) => value != null));
    const site = siteLabel(cheapest.source);
    parts[0] =
      cheapest.price === listing.price
        ? { label: 'Loyer', amount: cheapest.price!, estimated: false, basis: `charges de l’annonce ${site}, plus basses à loyer égal` }
        : {
            label: 'Loyer (annonce la moins chère)',
            amount: cheapest.price!,
            estimated: false,
            basis: `loyer et charges de l’annonce ${site} à ${cheapest.price} €, au lieu de ${listing.price} €`,
          };
    listing = { ...listing, ...stated, price: cheapest.price };
  }

  const field = chargesField(listing);
  const fromText = field == null ? chargesFromText(listing.chargesText) : null;
  if (field != null) parts.push({ label: 'Charges', amount: field, estimated: false, ...(listing.answers?.monthlyCharges !== undefined && { basis: 'réponse de l’agence' }) });
  else if (fromText?.inRent) parts.push({ label: 'Charges (comprises dans le loyer)', amount: 0, estimated: false });
  else if (fromText) parts.push({ label: 'Charges (lues dans le texte)', amount: fromText.amount, estimated: false });
  else parts.push({ label: 'Charges (non indiquées)', amount: settings.chargesWhenUnknown, estimated: true });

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

const amountEnd = (match: RegExpMatchArray, value: string) => match.index! + match[0].lastIndexOf(value) + value.length;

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
    ...[...t.matchAll(new RegExp(String.raw`(?:charges?|provisions?|forfait)\b([^\d€.]{0,40}?)${amount}`, 'g'))]
      .filter((m) => !/compris|hors|par (?:chambre|personne|occupant)|supplement/.test(m[1]))
      .map((m) => ({ index: m.index, value: m[2], end: amountEnd(m, m[2]) })),
    ...[...t.matchAll(new RegExp(String.raw`${amount}(?: ?\/ ?mois)? (?:de |pour )?(?:provisions? (?:de |pour )?)?(?:charges|provisions)`, 'g'))].map((m) => ({ index: m.index, value: m[1], end: amountEnd(m, m[1]) })),
  ].sort((a, b) => a.index - b.index);
  const perPerson = (index: number) => /^[^.]{0,30}?par (?:chambre|personne|occupant)/.test(t.slice(index, index + 50).replace(/^[^€a-z]*(?:€|eur\w*)/, ''));
  const toNumber = (value: string) => Number(value.replace(',', '.'));
  const first = candidates.filter((c) => !perPerson(c.index + c.value.length)).find((c) => toNumber(c.value) >= 5 && toNumber(c.value) <= 600);
  if (first !== undefined) {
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
