interface QuestionListing {
  street?: string | null;
  monthlyCharges?: number | null;
  waterIncluded?: boolean | null;
  heatingIncluded?: boolean | null;
  electricityIncluded?: boolean | null;
  internetIncluded?: boolean | null;
  netHabitableSurface?: number | null;
  peb?: string | null;
  heatingType?: string | null;
  floor?: number | null;
  hasLift?: boolean | null;
  hasTerrace?: boolean | null;
  hasGarden?: boolean | null;
  hasCellar?: boolean | null;
  isFurnished?: boolean | null;
  availableImmediately?: boolean | null;
  availabilityDate?: string | null;
  answers?: { hasLaundry?: boolean };
}

type Check = (listing: QuestionListing) => boolean;

const unknown = (key: keyof QuestionListing): Check => (listing) => listing[key] === null || listing[key] === undefined;

export const QUESTION_CONDITIONS = {
  address: { label: 'Adresse', missing: (l) => !l.street },
  monthlyCharges: { label: 'Charges', missing: unknown('monthlyCharges') },
  waterIncluded: { label: 'Eau comprise', missing: unknown('waterIncluded') },
  heatingIncluded: { label: 'Chauffage compris', missing: unknown('heatingIncluded') },
  electricityIncluded: { label: 'Électricité comprise', missing: unknown('electricityIncluded') },
  internetIncluded: { label: 'Internet compris', missing: unknown('internetIncluded') },
  netHabitableSurface: { label: 'Surface', missing: unknown('netHabitableSurface') },
  peb: { label: 'PEB', missing: unknown('peb') },
  heatingType: { label: 'Type de chauffage', missing: unknown('heatingType') },
  floor: { label: 'Étage', missing: unknown('floor') },
  hasLift: { label: 'Ascenseur', missing: unknown('hasLift') },
  hasTerrace: { label: 'Terrasse', missing: unknown('hasTerrace') },
  hasGarden: { label: 'Jardin', missing: unknown('hasGarden') },
  hasCellar: { label: 'Cave', missing: unknown('hasCellar') },
  isFurnished: { label: 'Meublé', missing: unknown('isFurnished') },
  hasLaundry: { label: 'Place pour machine à laver', missing: (l) => l.answers?.hasLaundry === undefined },
  availabilityDate: { label: 'Disponibilité', missing: (l) => !l.availableImmediately && !l.availabilityDate },
} satisfies Record<string, { label: string; missing: Check }>;

export type QuestionCondition = keyof typeof QUESTION_CONDITIONS;

export function isAsked(question: { missing?: QuestionCondition }, listing: QuestionListing): boolean {
  return !question.missing || QUESTION_CONDITIONS[question.missing].missing(listing);
}
