import type { ChecklistTemplateItem, Listing } from './api.ts';

const OPEN_STAGES = new Set(['a_contacter', 'contacte', 'dossier']);
const DESCRIPTION_LIMIT = 2000;

export const listingIds = (l: Listing) => [l.id, ...(l.groupHistory ?? []).map((h) => h.id)];

export const hasOpenVisit = (l: Listing) => !!l.visit && OPEN_STAGES.has(l.visit.stage);

export const localMinute = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export function nextAppointment(l: Listing, now = new Date()): string | undefined {
  const at = localMinute(now);
  return (l.visit?.appointments ?? []).map((a) => a.at).filter((a): a is string => !!a && a >= at.slice(0, a.length)).sort()[0];
}

export function summarize(l: Listing) {
  const others = (l.groupHistory ?? []).filter((h) => !h.removedAt);
  const firstPrice = l.priceHistory[0]?.price;
  const known = <T>(value: T | null | undefined) => value ?? undefined;
  const rent = l.transaction === 'for-rent';
  return {
    id: l.id,
    title: l.title,
    transaction: l.transaction,
    type: known(l.subtype ?? l.propertyType),
    price: l.price,
    firstPrice: firstPrice !== l.price ? firstPrice : undefined,
    otherPrices: [...new Set(others.map((h) => h.price).filter((p) => p != null && p !== l.price))].join(', ') || undefined,
    charges: known(l.monthlyCharges),
    rentPlusCharges: l.trueCost?.parts.filter((p) => !p.estimated && /^(Loyer|Charges)/.test(p.label)).reduce((sum, p) => sum + p.amount, 0),
    chargesUnknown: rent && l.trueCost?.parts.some((p) => p.estimated && p.label.startsWith('Charges')) ? true : undefined,
    trueCost: l.trueCost?.total,
    trueCostEstimated: l.trueCost?.estimated,
    chargesInclude: rent
      ? { water: known(l.waterIncluded), heating: known(l.heatingIncluded), electricity: known(l.electricityIncluded), internet: known(l.internetIncluded) }
      : undefined,
    chargesText: known(l.chargesText),
    address: [l.street, l.houseNumber, l.postalCode, l.locality].filter(Boolean).join(' '),
    bedrooms: known(l.bedroomCount),
    m2: known(l.netHabitableSurface),
    landM2: known(l.landSurface),
    peb: known(l.peb),
    kwhPerM2: known(l.energyConsumption),
    floor: known(l.floor),
    lift: known(l.hasLift),
    heating: known(l.heatingType),
    furnished: known(l.isFurnished),
    pets: known(l.petsAllowed),
    kitchen: known(l.kitchenType),
    terrace: l.hasTerrace ? (l.terraceSurface ?? true) : undefined,
    garden: l.hasGarden ? (l.gardenSurface ?? true) : undefined,
    cellar: known(l.hasCellar),
    condition: known(l.buildingCondition),
    built: known(l.constructionYear),
    available: l.availableImmediately ? 'now' : known(l.availabilityDate),
    transit: l.transit
      ? (['metro', 'tram', 'bus'] as const).flatMap((mode) => {
          const stop = l.transit?.[mode];
          return stop ? [`${mode}: ${stop.name} ${stop.walkMinutes}min [${stop.lines.map((line) => line.ref).join(',')}]`] : [];
        })
      : undefined,
    shops: l.shops
      ? ([['supermarket', l.shops.supermarkets[0]], ['bakery', l.shops.bakery], ['butcher', l.shops.butcher]] as const).flatMap(([kind, shop]) =>
          shop ? [`${kind}: ${shop.name} ${shop.walkMinutes}min`] : [],
        )
      : undefined,
    commute: l.commute?.map((c) => {
      const times = [
        `${c.transitMinutes == null ? '>2h' : `${c.transitMinutes}min`} transit${c.transitLines.length ? ` [${c.transitLines.join('>')}]` : ''}`,
        c.bikeMinutes != null && `${c.bikeMinutes}min bike`,
        c.carMinutes != null && `${c.carMinutes}min car`,
      ];
      return `${c.label}: ${times.filter(Boolean).join(', ')}`;
    }),
    flag: known(l.flagMain),
    agency: known(l.agencyName),
    firstSeen: l.firstSeenAt.slice(0, 10),
    removed: l.removedAt ? `${l.removedAt.slice(0, 10)}${l.removedReason ? ` (${l.removedReason})` : ''}` : undefined,
    status: l.status,
    visitStage: l.visit?.stage,
    note: l.ownerNote || undefined,
    url: l.url,
  };
}

export function detail(l: Listing, templates: ChecklistTemplateItem[]) {
  return {
    ...summarize(l),
    description: l.description ?? (l.description === null ? 'No text found in the listing: open its link to check.' : 'Not read yet: it is filled at the next sync.'),
    descriptionCut: (l.description?.length ?? 0) >= DESCRIPTION_LIMIT || undefined,
    priceHistory: l.priceHistory.length > 1 ? l.priceHistory.map((p) => `${p.date.slice(0, 10)}: ${p.price}`) : undefined,
    trueCostParts: l.trueCost?.parts.map((p) => `${p.label}: ${p.amount}${p.estimated ? ' (estimated)' : ''}${p.basis ? `, ${p.basis}` : ''}`),
    otherListings: l.groupHistory?.map((h) => ({ id: h.id, price: h.price, agency: h.agencyName, online: !h.removedAt, url: h.url })),
    publicSale: l.publicSale,
    visit: l.visit ? { ...l.visit, checklist: visitChecklist(l, templates) } : undefined,
  };
}

export function openVisits(listings: Listing[], templates: ChecklistTemplateItem[], now = new Date()) {
  return listings
    .filter(hasOpenVisit)
    .map((l) => ({
      ...summarize(l),
      nextAppointment: nextAppointment(l, now),
      appointments: l.visit!.appointments,
      checklist: visitChecklist(l, templates),
      stageSince: l.visit!.history.at(-1)?.date.slice(0, 10),
    }))
    .sort((a, b) => (a.nextAppointment ?? '\uffff').localeCompare(b.nextAppointment ?? '\uffff'));
}

export function visitChecklist(l: Listing, templates: ChecklistTemplateItem[]) {
  const entries = l.visit?.checklist ?? [];
  const kind = l.propertyType?.startsWith('APARTMENT') ? 'apartment' : 'house';
  const fromTemplates = templates
    .filter((t) => (t.transaction === 'all' || t.transaction === l.transaction) && (t.kind === 'all' || t.kind === kind))
    .map((t) => ({ label: t.label, done: entries.find((e) => e.templateId === t.id)?.done ?? false, templateId: t.id }));
  return [...fromTemplates, ...entries.filter((e) => !e.templateId)];
}

export function agencyStats(listings: Listing[]) {
  const byAgency = Map.groupBy(listings, (l) => l.agencyName?.trim() || 'Unknown agency');
  return [...byAgency].map(([agency, homes]) => {
    const priced = homes.filter((l) => l.price !== null);
    const communes = Map.groupBy(homes.filter((l) => l.status !== 'non'), (l) => l.locality ?? l.postalCode ?? 'Unknown');
    const count = (status: Listing['status']) => homes.filter((l) => l.status === status).length;
    return {
      agency,
      total: homes.length,
      online: homes.filter((l) => !l.removedAt).length,
      pending: count('pending'),
      oui: count('oui'),
      peutetre: count('peutetre'),
      non: count('non'),
      sold: homes.filter((l) => l.flagMain === 'sold' || l.removedReason === 'sold').length,
      removed: homes.filter((l) => l.removedAt).length,
      avgPrice: priced.length ? Math.round(priced.reduce((sum, l) => sum + l.price!, 0) / priced.length) : null,
      communes: [...communes].sort(([, a], [, b]) => b.length - a.length).map(([name, list]) => `${name} (${list.length})`),
    };
  }).sort((a, b) => b.oui - a.oui || b.peutetre - a.peutetre || b.non - a.non);
}
