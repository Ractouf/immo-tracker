import type { ContactProfile, Listing } from '../models/listing.model';

const KINDS: Record<string, string> = { FLAT_STUDIO: 'le studio', DUPLEX: 'le duplex', TRIPLEX: 'le triplex', PENTHOUSE: 'le penthouse', KOT: 'le kot' };

const sentenceCase = (name: string) => (name === name.toUpperCase() ? name.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (start) => start.toUpperCase()) : name);

export function contactAds(listing: Listing): Listing[] {
  const ads = [listing, ...(listing.groupHistory ?? [])];
  const live = ads.filter((l) => !l.removedAt);
  return live.length ? live : ads.slice(0, 1);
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
