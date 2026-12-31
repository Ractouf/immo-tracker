import { HEATING_LABELS } from './listing-details';
import { LISTING_CATEGORIES, LISTING_STATUSES } from './listing-statuses';
import { municipalityLabel } from './municipalities';
import { Listing, ListingDetails, ListingStatus } from '../models/listing.model';
import { TableCellType } from '../table/table.enum';
import { TableAttribute } from '../table/table.type';
import { isInZone } from '../utils/zone';

const ONLY_FOR: Record<string, ListingDetails['transaction']> = {
  'under-option': 'for-sale',
  auction: 'for-sale',
  total: 'for-rent',
  'true-cost': 'for-rent',
  charges: 'for-rent',
  'water-included': 'for-rent',
  'heating-included': 'for-rent',
  'electricity-included': 'for-rent',
  'internet-included': 'for-rent',
  furnished: 'for-rent',
  pets: 'for-rent',
};

export function listingAttributes(): TableAttribute[] {
  return [
    { name: 'title', label: 'Titre', type: TableCellType.Text, param: 'title' },
    { name: 'locality', label: 'Commune', type: TableCellType.Text, isFilter: false },
    { name: 'postalCode', label: 'Commune', type: TableCellType.Text, values: [], multi: true, param: 'municipality' },
    { name: 'agencyNames', label: 'Agence', type: TableCellType.Text, values: [], multi: true, param: 'agency', filterComparison: (agency: string, wanted: string) => agency === wanted },
    { name: 'subtype', label: 'Sous-type', type: TableCellType.Text, values: [], param: 'subtype' },
    { name: 'flagMain', label: 'État', type: TableCellType.Text, values: [], param: 'state' },
    { name: 'peb', label: 'PEB', type: TableCellType.Text, values: [], multi: true, param: 'peb', filterComparison: (peb: string | null, wanted: string) => peb === wanted },
    {
      name: 'flagMain', filterKey: 'underOption', label: 'Sous option', type: TableCellType.Boolean, param: 'under-option',
      filterComparison: (flag: string | null, underOption: boolean) => (flag === 'under_option') === underOption,
    },
    { name: 'isAuction', label: 'Vente publique', type: TableCellType.Boolean, param: 'auction', filterComparison: (isAuction: boolean | undefined, wanted: boolean) => !!isAuction === wanted },
    { name: 'price', label: 'Prix', unit: '€', type: TableCellType.Currency, param: 'price' },
    { name: 'bedroomCount', label: 'Chambres', type: TableCellType.Number, param: 'bedrooms' },
    { name: 'netHabitableSurface', label: 'Surface habitable', unit: 'm²', type: TableCellType.Number, param: 'surface' },
    { name: 'landSurface', label: 'Terrain', unit: 'm²', type: TableCellType.Number, param: 'land' },
    { name: 'totalMonthlyCost', label: 'Total', unit: '€/mois, charges comprises', type: TableCellType.Currency, param: 'total' },
    { name: 'trueCost.total', label: 'Coût réel estimé', unit: '€/mois', type: TableCellType.Currency, param: 'true-cost' },
    { name: 'monthlyCharges', label: 'Charges', unit: '€/mois', type: TableCellType.Currency, param: 'charges' },
    { name: 'floor', label: 'Étage', type: TableCellType.Number, param: 'floor' },
    { name: 'transit.nearestWalkMinutes', label: 'Transports', unit: 'min à pied', type: TableCellType.Number, param: 'stop-min' },
    { name: 'transit.metro.walkMinutes', label: 'Métro', unit: 'min à pied', type: TableCellType.Number, param: 'metro-min' },
    { name: 'transit.tram.walkMinutes', label: 'Tram', unit: 'min à pied', type: TableCellType.Number, param: 'tram-min' },
    { name: 'transit.train.walkMinutes', label: 'Train', unit: 'min à pied', type: TableCellType.Number, param: 'train-min' },
    { name: 'commuteTransitMinutes', label: 'Trajet en transports', unit: 'min', type: TableCellType.Number, param: 'commute-transit' },
    { name: 'commuteBikeMinutes', label: 'Trajet à vélo', unit: 'min', type: TableCellType.Number, param: 'commute-bike' },
    { name: 'commuteCarMinutes', label: 'Trajet en voiture', unit: 'min', type: TableCellType.Number, param: 'commute-car' },
    { name: 'energyConsumption', label: 'Énergie', unit: 'kWh/m²/an', type: TableCellType.Number, param: 'energy' },
    {
      name: 'heatingType', label: 'Chauffage', type: TableCellType.Text, multi: true, param: 'heating',
      values: Object.entries(HEATING_LABELS).map(([id, value]) => ({ id, value })),
      filterComparison: (heating: string | null, wanted: string) => heating === wanted,
    },
    { name: 'waterIncluded', label: 'Eau comprise', type: TableCellType.Boolean, param: 'water-included', filterComparison: (v: boolean | null, wanted: boolean) => v === wanted },
    { name: 'heatingIncluded', label: 'Chauffage compris', type: TableCellType.Boolean, param: 'heating-included', filterComparison: (v: boolean | null, wanted: boolean) => v === wanted },
    { name: 'electricityIncluded', label: 'Électricité comprise', type: TableCellType.Boolean, param: 'electricity-included', filterComparison: (v: boolean | null, wanted: boolean) => v === wanted },
    { name: 'internetIncluded', label: 'Internet compris', type: TableCellType.Boolean, param: 'internet-included', filterComparison: (v: boolean | null, wanted: boolean) => v === wanted },
    { name: 'isFurnished', label: 'Meublé', type: TableCellType.Boolean, param: 'furnished', filterComparison: (v: boolean | null, wanted: boolean) => v === wanted },
    { name: 'petsAllowed', label: 'Animaux acceptés', type: TableCellType.Boolean, param: 'pets', filterComparison: (v: boolean | null, wanted: boolean) => v === wanted },
    { name: 'hasLift', label: 'Ascenseur', type: TableCellType.Boolean, param: 'lift', filterComparison: (v: boolean | null, wanted: boolean) => !!v === wanted },
    { name: 'hasTerrace', label: 'Terrasse', type: TableCellType.Boolean, param: 'terrace', filterComparison: (v: boolean | null, wanted: boolean) => !!v === wanted },
    { name: 'hasGarden', label: 'Jardin', type: TableCellType.Boolean, param: 'garden', filterComparison: (v: boolean | null, wanted: boolean) => !!v === wanted },
    { name: 'hasCellar', label: 'Cave', type: TableCellType.Boolean, param: 'cellar', filterComparison: (v: boolean | null, wanted: boolean) => !!v === wanted },
    { name: 'availableImmediately', label: 'Libre de suite', type: TableCellType.Boolean, param: 'available-now', filterComparison: (v: boolean | null, wanted: boolean) => !!v === wanted },
    { name: 'toVisit', label: 'Visite en cours', type: TableCellType.Boolean, param: 'to-visit' },
    { name: 'latitude', filterKey: 'zone', label: 'Zone', type: TableCellType.Zone, param: 'zone', filterComparison: (_: unknown, zone: string, listing: Listing) => isInZone(listing.latitude, listing.longitude, zone) },
  ];
}

export function statusAttribute(): TableAttribute {
  return {
    name: 'status', label: 'Réponse', type: TableCellType.Text, multi: true, param: 'status',
    paramValues: Object.fromEntries(LISTING_CATEGORIES.map((category) => [category, LISTING_STATUSES[category].slug])),
    values: LISTING_CATEGORIES.map((id) => ({ id, value: LISTING_STATUSES[id].label })),
    filterComparison: (status: ListingStatus, wanted: string, listing: Listing) => (wanted === 'removed' ? !!listing.removedAt : !listing.removedAt && status === wanted),
  };
}

export function fillFilterValues(attributes: TableAttribute[], listings: Listing[]): void {
  const transactions = new Set(listings.map((l) => l.transaction ?? 'for-sale'));
  for (const attribute of attributes) {
    const only = attribute.param && ONLY_FOR[attribute.param];
    if (only) attribute.isFilter = transactions.has(only);
  }

  for (const name of ['agencyNames', 'subtype', 'flagMain', 'peb'] as const) {
    const attribute = attributes.find((a) => a.name === name);
    if (attribute) attribute.values = [...new Set(listings.flatMap((l) => l[name] ?? []).filter((v): v is string => !!v))].sort();
  }

  const postalCodeAttribute = attributes.find((a) => a.name === 'postalCode');
  if (!postalCodeAttribute) return;
  const localityByPostalCode = new Map<string, string | null>();
  for (const l of listings) {
    if (l.postalCode && !localityByPostalCode.has(l.postalCode)) localityByPostalCode.set(l.postalCode, l.locality);
  }
  postalCodeAttribute.values = [...localityByPostalCode.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([postalCode, locality]) => ({ id: postalCode, value: municipalityLabel(postalCode, locality) }));
}
