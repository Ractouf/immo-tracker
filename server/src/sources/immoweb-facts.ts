/**
 * Every fact of an Immoweb ad as label/value rows for the listing page. Known keys get a French label; any other
 * key the site adds is still shown, with its name spelled out, so nothing the ad says is hidden.
 */
const LABELS: Record<string, string> = {
  'property.subtype': 'Type de bien',
  'property.bedroomCount': 'Chambres',
  'property.roomCount': 'Pièces',
  'property.bathroomCount': 'Salles de bain',
  'property.showerRoomCount': 'Salles de douche',
  'property.toiletCount': 'Toilettes',
  'property.netHabitableSurface': 'Surface habitable (m²)',
  'property.livingRoom.surface': 'Séjour (m²)',
  'property.kitchen.surface': 'Cuisine (m²)',
  'property.kitchen.type': 'Cuisine',
  'property.location.floor': 'Étage',
  'property.location.street': 'Rue',
  'property.location.number': 'Numéro',
  'property.location.box': 'Boîte',
  'property.location.postalCode': 'Code postal',
  'property.location.locality': 'Commune',
  'property.monthlyCosts': 'Charges (€/mois)',
  'property.hasBasement': 'Cave',
  'property.basement.surface': 'Cave (m²)',
  'property.hasAttic': 'Grenier',
  'property.hasLift': 'Ascenseur',
  'property.hasTerrace': 'Terrasse',
  'property.terraceSurface': 'Terrasse (m²)',
  'property.terraceOrientation': 'Orientation de la terrasse',
  'property.hasGarden': 'Jardin',
  'property.gardenSurface': 'Jardin (m²)',
  'property.gardenOrientation': 'Orientation du jardin',
  'property.hasBalcony': 'Balcon',
  'property.hasLaundryRoom': 'Buanderie',
  'property.hasDressingRoom': 'Dressing',
  'property.hasDisabledAccess': 'Accès PMR',
  'property.hasVisiophone': 'Vidéophone',
  'property.hasCableTV': 'Télédistribution',
  'property.hasInternet': 'Internet',
  'property.hasAirConditioning': 'Air conditionné',
  'property.hasArmoredDoor': 'Porte blindée',
  'property.hasCaretakerOrConcierge': 'Concierge',
  'property.parkingCountIndoor': 'Parkings intérieurs',
  'property.parkingCountOutdoor': 'Parkings extérieurs',
  'property.building.condition': 'État du bâtiment',
  'property.building.constructionYear': 'Année de construction',
  'property.building.facadeCount': 'Façades',
  'property.building.floorCount': 'Étages du bâtiment',
  'property.building.hasSyndicator': 'Syndic',
  'property.energy.heatingType': 'Chauffage',
  'property.energy.hasDoubleGlazing': 'Double vitrage',
  'property.energy.hasHeatPump': 'Pompe à chaleur',
  'property.energy.hasPhotovoltaicPanels': 'Panneaux photovoltaïques',
  'property.energy.hasThermicPanels': 'Panneaux solaires thermiques',
  'property.propertyCertificates.hasSeparateElectricityMeter': 'Compteur électrique individuel',
  'property.propertyCertificates.hasSeparateGasMeter': 'Compteur de gaz individuel',
  'property.propertyCertificates.hasSeparateWaterMeter': 'Compteur d’eau individuel',
  'property.constructionPermit.mostRecentUrbanDevelopmentZoning': 'Affectation urbanistique',
  'transaction.availabilityDate': 'Disponible le',
  'transaction.certificates.epcScore': 'PEB',
  'transaction.certificates.primaryEnergyConsumptionPerSqm': 'Énergie primaire (kWh/m²/an)',
  'transaction.certificates.carbonEmission': 'CO₂ (kg/m²/an)',
  'transaction.certificates.epcReference': 'Numéro du certificat PEB',
  'transaction.rental.monthlyRentalPrice': 'Loyer (€/mois)',
  'transaction.rental.monthlyRentalCosts': 'Charges (€/mois)',
  'transaction.rental.isFurnished': 'Meublé',
  'transaction.rental.areSmallPetsAllowed': 'Petits animaux acceptés',
  'transaction.rental.areBigPetsAllowed': 'Grands animaux acceptés',
  'transaction.rental.leaseDuration': 'Durée du bail',
  'transaction.sale.price': 'Prix',
  'transaction.sale.cadastralIncome': 'Revenu cadastral',
  'publication.creationDate': 'Publiée le',
  'publication.lastModificationDate': 'Modifiée le',
};

/** Repeats of other rows, coordinates, internal codes and the other-language texts. */
const SKIPPED = /^property\.(type|title|name|description|alternativeDescriptions|location\.(country|region|province|district|latitude|longitude|regionCode|type|approximated|placeName|distance))\b|\.(id|url|Url)$|^transaction\.(type|subtype|certificates\.epcUrl)$|^publication\.(visualisationOption|detailedPageVisibility)|^property\.(bedrooms|bathrooms|showerRooms|toilets)$|^property\.rentAmount/;

const spelled = (path: string) => {
  const key = path.split('.').pop()!.replace(/^(has|is|are)(?=[A-Z])/, '');
  const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const shown = (value: unknown) => (value === true ? 'Oui' : String(value).replace(/^(\d{4}-\d{2}-\d{2})T.*$/, '$1'));

export function immowebFacts(classified: any): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  const walk = (value: unknown, path: string) => {
    if (value === null || value === undefined || value === false || value === '' || SKIPPED.test(path)) return;
    if (Array.isArray(value)) {
      if (value.length && value.every((v) => typeof v !== 'object')) rows.push({ label: LABELS[path] ?? spelled(path), value: value.join(', ') });
      return;
    }
    if (typeof value === 'object') {
      for (const [key, v] of Object.entries(value)) walk(v, `${path}.${key}`);
      return;
    }
    if (value === 'NOT_SPECIFIED' || value === 'UNKNOWN') return;
    rows.push({ label: LABELS[path] ?? spelled(path), value: shown(value) });
  };
  walk(classified?.property, 'property');
  walk(classified?.transaction, 'transaction');
  walk(classified?.publication, 'publication');
  // One row per label: "Charges" appears both on the property and the rental.
  return [...new Map(rows.map((r) => [r.label, r])).values()];
}
