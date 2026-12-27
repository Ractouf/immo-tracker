import type { ContactProfile, Listing } from '../models/listing.model';

export interface ContactQuestion {
  text: string;
  selected: boolean;
}

const LAUNDRY = /machines? [àa] laver|lave[- ]linge|buanderie|lavanderie|s[èe]che[- ]linge|washing[- ]machine|\bwasher\b|laundry|wasmachine|wasplaats|was\/droog/i;
const HEATING = /chaudi[èe]re|chauffage[^.\n]{0,40}\b(?:gaz|mazout|[ée]lectrique)|pompe [àa] chaleur|heat pump|(?:gas|central|electric) heating|gas boiler|(?:centrale|gas)verwarming/i;
const KINDS: Record<string, string> = { FLAT_STUDIO: 'le studio', DUPLEX: 'le duplex', TRIPLEX: 'le triplex', PENTHOUSE: 'le penthouse', KOT: 'le kot' };

const sentenceCase = (name: string) => (name === name.toUpperCase() ? name.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (start) => start.toUpperCase()) : name);

export function contactAds(listing: Listing): Listing[] {
  const ads = [listing, ...(listing.groupHistory ?? [])];
  const live = ads.filter((l) => !l.removedAt);
  return live.length ? live : ads.slice(0, 1);
}

export function contactQuestions(listing: Listing): ContactQuestion[] {
  const questions: ContactQuestion[] = [];
  const ask = (missing: boolean, text: string) => missing && questions.push({ text, selected: true });
  const offer = (text: string) => questions.push({ text, selected: false });
  const apartment = listing.propertyType === 'APARTMENT';
  const rent = listing.transaction === 'for-rent';

  const mentions = (subject: RegExp) => contactAds(listing).some((l) => subject.test(l.description ?? ''));

  ask(!listing.street, 'Quelle est l’adresse exacte du bien ?');
  if (rent) {
    const charges = listing.trueCost?.parts.find((p) => p.label.startsWith('Charges'));
    const amount = !charges || charges.estimated ? null : charges.amount;
    if (amount === null) ask(true, 'À combien s’élèvent les charges mensuelles et que comprennent-elles ?');
    else {
      const unclear = [listing.waterIncluded == null && 'l’eau', listing.heatingIncluded == null && 'le chauffage'].filter(Boolean).join(' et ');
      ask(!!unclear, `Les charges${amount ? ` (${amount} €)` : ''} comprennent-elles ${unclear} ?`);
    }
    ask(listing.answers?.hasLaundry === undefined && !mentions(LAUNDRY), 'Y a-t-il un emplacement avec raccordement pour une machine à laver ?');
  }
  ask(!listing.netHabitableSurface, 'Quelle est la surface habitable ?');
  ask(!listing.peb, 'Quel est le PEB du bien ?');
  ask(!listing.heatingType && !mentions(HEATING), 'Quel est le type de chauffage ?');
  ask(apartment && listing.floor == null, 'À quel étage se trouve le bien, et y a-t-il un ascenseur ?');
  if (rent) {
    ask(!listing.availableImmediately && !listing.availabilityDate, 'À partir de quelle date le bien est-il disponible ?');
    offer('Quel est le montant de la garantie locative ?');
    offer('La domiciliation est-elle possible ?');
    offer('Quels documents souhaitez-vous pour le dossier ?');
  } else {
    if (apartment) offer('Quel est le montant des charges de copropriété, et des travaux sont-ils prévus ?');
    offer('Le bien est-il conforme sur le plan urbanistique et électrique ?');
  }
  return questions;
}

export function contactMessage(ad: Listing, sourceLabel: string, profile: ContactProfile, questions: string[]): string {
  const kind = KINDS[ad.subtype ?? ''] ?? (ad.propertyType === 'APARTMENT' ? 'l’appartement' : 'la maison');
  const rent = ad.transaction === 'for-rent';
  const town = [ad.postalCode, ad.locality && sentenceCase(ad.locality)].filter(Boolean).join(' ');
  const place = [[ad.street, ad.street && ad.houseNumber].filter(Boolean).join(' '), town].filter(Boolean).join(', ');
  const price = ad.price === null ? '' : ` à ${ad.price.toLocaleString('fr-BE').replace(/\s/g, ' ')} €${rent ? ' par mois' : ''}`;
  const availability = profile.availability.trim().replace(/[.\s]+$/, '');
  const paragraphs = [
    'Bonjour,',
    `Votre annonce ${sourceLabel} (réf. ${ad.sourceId.toUpperCase()}) pour ${kind} ${rent ? 'à louer' : 'à vendre'}${place ? ` (${place})` : ''}${price} m’intéresse. Ce bien est-il toujours disponible ?`,
    profile.situation.trim(),
    `J’aimerais le visiter.${availability ? ` Mes disponibilités : ${availability}.` : ' Quand serait-ce possible ?'}`,
    questions.length ? `Pourriez-vous aussi me préciser :\n${questions.map((q) => `- ${q}`).join('\n')}` : '',
    ['Merci d’avance,', profile.name.trim(), profile.phone.trim()].filter(Boolean).join('\n').replace(/^Merci d’avance,$/, 'Merci d’avance.'),
  ];
  return paragraphs.filter(Boolean).join('\n\n');
}
