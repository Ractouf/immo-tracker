type Transaction = 'for-rent' | 'for-sale';
type Kind = 'house' | 'apartment';

interface FieldRule {
  label: string;
  transaction?: Transaction;
  kind?: Kind;
}

interface FieldListing {
  transaction?: string | null;
  propertyType?: string | null;
}

export const LISTING_FIELDS = {
  price: { label: 'Prix' },
  monthlyCharges: { label: 'Charges', transaction: 'for-rent' },
  waterIncluded: { label: 'Eau comprise', transaction: 'for-rent' },
  heatingIncluded: { label: 'Chauffage compris', transaction: 'for-rent' },
  electricityIncluded: { label: 'Électricité comprise', transaction: 'for-rent' },
  internetIncluded: { label: 'Internet compris', transaction: 'for-rent' },
  publicSale: { label: 'Vente publique', transaction: 'for-sale' },
  bedroomCount: { label: 'Chambres' },
  netHabitableSurface: { label: 'Surface' },
  landSurface: { label: 'Terrain', kind: 'house' },
  peb: { label: 'PEB' },
  heatingType: { label: 'Type de chauffage' },
  floor: { label: 'Étage', kind: 'apartment' },
  hasLift: { label: 'Ascenseur', kind: 'apartment' },
  hasTerrace: { label: 'Terrasse' },
  hasGarden: { label: 'Jardin' },
  hasCellar: { label: 'Cave' },
  isFurnished: { label: 'Meublé', transaction: 'for-rent' },
  hasLaundry: { label: 'Place pour machine à laver', transaction: 'for-rent' },
  availabilityDate: { label: 'Disponibilité', transaction: 'for-rent' },
} satisfies Record<string, FieldRule>;

export type ListingField = keyof typeof LISTING_FIELDS;

export function listingKind(listing: FieldListing): Kind {
  return listing.propertyType?.startsWith('APARTMENT') ? 'apartment' : 'house';
}

export function fieldApplies(field: ListingField, listing: FieldListing): boolean {
  const rule: FieldRule = LISTING_FIELDS[field];
  return (!rule.transaction || rule.transaction === (listing.transaction ?? 'for-sale')) && (!rule.kind || rule.kind === listingKind(listing));
}

const CONDITION_FIELDS = [
  'monthlyCharges',
  'waterIncluded',
  'heatingIncluded',
  'electricityIncluded',
  'internetIncluded',
  'netHabitableSurface',
  'peb',
  'heatingType',
  'floor',
  'hasLift',
  'hasTerrace',
  'hasGarden',
  'hasCellar',
  'isFurnished',
  'hasLaundry',
  'availabilityDate',
] as const;

type ConditionField = (typeof CONDITION_FIELDS)[number];

export type QuestionCondition = 'address' | ConditionField;

export const QUESTION_CONDITIONS = {
  address: 'Adresse',
  ...Object.fromEntries(CONDITION_FIELDS.map((field) => [field, LISTING_FIELDS[field].label])),
} as Record<QuestionCondition, string>;

interface QuestionListing extends FieldListing, Partial<Record<ConditionField, unknown>> {
  street?: string | null;
  availableImmediately?: boolean | null;
  answers?: { hasLaundry?: boolean };
}

function known(condition: QuestionCondition, listing: QuestionListing): boolean {
  if (condition === 'address') return !!listing.street;
  if (condition === 'hasLaundry') return listing.answers?.hasLaundry !== undefined;
  if (condition === 'availabilityDate') return !!listing.availableImmediately || !!listing.availabilityDate;
  return listing[condition] != null;
}

export function isAsked(question: { missing?: QuestionCondition }, listing: QuestionListing): boolean {
  const condition = question.missing;
  if (!condition) return true;
  if (condition !== 'address' && !fieldApplies(condition, listing)) return false;
  return !known(condition, listing);
}
