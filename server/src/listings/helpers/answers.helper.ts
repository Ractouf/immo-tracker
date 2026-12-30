import type { Listing, ListingAnswers } from '../listing.type';

const PEB = /^(?:A\+{0,2}|[B-G])$/;
const HEATING = new Set(['GAS', 'ELECTRIC', 'FUELOIL', 'PELLET', 'WOOD', 'SOLAR', 'CARBON']);

const between = (min: number, max: number) => (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const bool = (v: unknown) => typeof v === 'boolean';

const VALID: Record<keyof ListingAnswers, (value: unknown) => boolean> = {
  monthlyCharges: between(0, 5000),
  waterIncluded: bool,
  heatingIncluded: bool,
  electricityIncluded: bool,
  internetIncluded: bool,
  netHabitableSurface: between(1, 10000),
  peb: (v) => typeof v === 'string' && PEB.test(v),
  heatingType: (v) => typeof v === 'string' && HEATING.has(v),
  floor: (v) => Number.isInteger(v) && between(-5, 100)(v),
  hasLift: bool,
  availabilityDate: (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)),
  hasLaundry: bool,
  isFurnished: bool,
  hasTerrace: bool,
  hasGarden: bool,
  hasCellar: bool,
};

const KEYS = Object.keys(VALID) as (keyof ListingAnswers)[];

export function parseAnswers(input: unknown): { answers: ListingAnswers; invalid: string[] } {
  const given = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const filled = KEYS.filter((key) => given[key] !== undefined && given[key] !== null && given[key] !== '');
  return {
    answers: Object.fromEntries(filled.filter((key) => VALID[key](given[key])).map((key) => [key, given[key]])) as ListingAnswers,
    invalid: filled.filter((key) => !VALID[key](given[key])),
  };
}

export function groupAnswers(members: Listing[]): ListingAnswers {
  return Object.assign({}, ...members.map((m) => m.answers ?? {})) as ListingAnswers;
}

export function withAnswers(listing: Listing, answers: ListingAnswers): Listing {
  const { hasLaundry: _, ...known } = answers;
  const filled: Listing = { ...listing, ...known, answers };
  if (answers.monthlyCharges !== undefined) {
    filled.chargesText = null;
    filled.totalMonthlyCost = listing.price === null ? null : listing.price + answers.monthlyCharges;
  }
  if (answers.peb !== undefined && answers.peb !== listing.peb) filled.energyConsumption = null;
  if (answers.availabilityDate !== undefined) filled.availableImmediately = false;
  return filled;
}
