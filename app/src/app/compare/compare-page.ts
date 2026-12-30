import { formatDate } from '@angular/common';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Component, DestroyRef, Inject, LOCALE_ID, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Badge } from '../shared/badge/badge';
import { EmptyState } from '../shared/empty-state/empty-state';
import { COMMUTE_MODE_ITEMS, DestinationsService } from '../options/destinations/destinations.service';
import { CommuteMode, Listing, ListingCommute } from '../shared/models/listing.model';
import { PageHeader } from '../shared/page-header/page-header';
import { LISTING_FIELDS, ListingField, fieldApplies } from '@common/listing-fields.helper';
import { PEB_ORDER } from '@common/listing-sort.helper';
import { availabilityLabel, chargesCover, floorLabel, priceSpread, publicSaleLabel, NearbyPlace, STOP_CHIP_CLASS, flagLabel, nearbyShops, publicSalePrice, stopChipContent, transitStops } from '../shared/card/listing-details';
import { UNKNOWN_AGENCY } from '../shared/constants/agencies';
import { DATE_FORMATS } from '../shared/constants/date-formats';
import { HEATING_LABELS, label } from '../shared/constants/listing-details';
import { visitLabel, visitProgress, visitWhen } from '../shared/constants/visit-stages';
import { SourcesService } from '../shared/services/sources.service';
import { propertyPriceHistory } from '../shared/utils/price-history';
import { formatMinutes } from '../shared/pipes/minutes.pipe';
import { formatPrice } from '../shared/pipes/price.pipe';
import { PATHS } from '../shared/constants/paths';
import { CompareService } from '../shared/services/compare.service';
import { ListingsStore } from '../shared/services/listings-store.service';

interface Cell {
  text: string;
  sub?: string;
  chips?: { title: string; html: SafeHtml }[];
  lines?: string[];
  best?: boolean;
}

interface CompareRow {
  label: string;
  cells: Cell[];
}

const yesNo = (value: boolean | null | undefined) => (value == null ? '–' : value ? 'Oui' : 'Non');

function placeOf(listing: Listing): string {
  const street = [listing.street, listing.street && listing.houseNumber].filter(Boolean).join(' ');
  return [street, [listing.postalCode, listing.locality].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}

@Component({
  selector: 'app-compare-page',
  imports: [Badge, EmptyState, PageHeader],
  templateUrl: './compare-page.html',
})
export class ComparePage implements OnInit {
  readonly PATHS = PATHS;
  readonly stopChipClass = STOP_CHIP_CLASS;
  selected: Listing[] = [];
  groups: { title: string; rows: CompareRow[] }[] = [];
  private preferred = new Map<string, CommuteMode[]>();

  constructor(
    readonly store: ListingsStore,
    private readonly compare: CompareService,
    private readonly sources: SourcesService,
    private readonly destinationsService: DestinationsService,
    private readonly sanitizer: DomSanitizer,
    private readonly destroyRef: DestroyRef,
    @Inject(LOCALE_ID) private readonly locale: string,
  ) { }

  ngOnInit(): void {
    this.store.changes.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh());
    void this.destinationsService.all().then((all) => {
      this.preferred = new Map(all.map((d) => [d.id, d.preferred ?? []]));
      this.build();
    });
    void this.store.loadAll();
  }

  refresh(): void {
    const candidates = this.store.visible([...this.store.lists.oui, ...this.store.lists.peutetre]).filter((l) => !l.removedAt);
    this.selected = this.compare.ids.map((id) => candidates.find((l) => l.id === id)).filter((l): l is Listing => !!l);
    this.build();
  }

  readonly placeOf = placeOf;
  readonly flagLabel = flagLabel;

  remove(id: string): void {
    this.compare.toggle(id);
    this.refresh();
  }

  private build(): void {
    const all = this.selected;
    const row = (label: string, cell: (l: Listing) => Omit<Cell, 'best'>, value?: (l: Listing) => number | null | undefined, higher = false, field?: ListingField): CompareRow[] => {
      const applies = (l: Listing) => !field || fieldApplies(field, l);
      if (!all.some(applies)) return [];
      const values = all.map((l) => (applies(l) ? value?.(l) ?? null : null));
      const known = values.filter((v): v is number => v !== null);
      const best = known.length > 1 && new Set(known).size > 1 ? (higher ? Math.max(...known) : Math.min(...known)) : null;
      const cells: Cell[] = all.map((l, i) => (applies(l) ? { ...cell(l), best: best !== null && values[i] === best } : { text: '–' }));
      return cells.every((c) => c.text === '–' && !c.sub && !c.chips && !c.lines) ? [] : [{ label, cells }];
    };
    const rent = all.every((l) => l.transaction === 'for-rent');
    const price = (value: number | null | undefined) => formatPrice(value, this.locale);
    const date = (value: string | null | undefined) => (value ? formatDate(value, DATE_FORMATS.full, this.locale) : '–');
    const surface = (l: Listing) => l.netHabitableSurface;
    const perSquareMeter = (l: Listing) => (l.price && l.netHabitableSurface ? l.price / l.netHabitableSurface : null);
    const pebRank = (l: Listing) => (l.peb ? PEB_ORDER.findIndex((p) => p === l.peb) : -1);
    const destinations = [...new Map(all.flatMap((l) => l.commute ?? []).map((c) => [c.destinationId, c.label])).entries()];
    const commute = (l: Listing, id: string) => l.commute?.find((c) => c.destinationId === id);
    const minutes = (c: ListingCommute | undefined, mode: CommuteMode) => (mode === 'transit' ? c?.transitMinutes : mode === 'bike' ? c?.bikeMinutes : c?.carMinutes);
    const modeText = (c: ListingCommute | undefined, mode: CommuteMode) => `${COMMUTE_MODE_ITEMS.find((m) => m.id === mode)!.value} ${formatMinutes(minutes(c, mode))}`;
    const trip = (c: ListingCommute | undefined, preferred: CommuteMode[]): Omit<Cell, 'best'> => {
      if (!c) return { text: '–' };
      const others = COMMUTE_MODE_ITEMS.map((m) => m.id).filter((m) => !preferred.includes(m) && minutes(c, m) != null);
      const lines = preferred.includes('transit') && c.transitLines.length ? c.transitLines.join(' → ') : null;
      return { text: preferred.map((m) => modeText(c, m)).join(' · '), sub: [lines, ...others.map((m) => modeText(c, m))].filter(Boolean).join(' · ') || undefined };
    };
    const chips = (places: NearbyPlace[]): Omit<Cell, 'best'> =>
      places.length ? { text: '', chips: places.map((p) => ({ title: p.stop.name, html: this.sanitizer.bypassSecurityTrustHtml(stopChipContent(p.icon, p.stop)) })) } : { text: '–' };
    const visitNotes = (l: Listing) => l.visit?.appointments.map((a) => a.notes).filter(Boolean).join(' ') || '–';

    const outside = (l: Listing) => [l.hasTerrace && `Terrasse${l.terraceSurface ? ` ${l.terraceSurface} m²` : ''}`, l.hasGarden && 'Jardin'].filter(Boolean).join(', ') || '–';
    const onlineSince = (l: Listing) => [l, ...(l.groupHistory ?? [])].map((m) => m.firstSeenAt).reduce((a, b) => (b < a ? b : a));
    const sites = (l: Listing) => [...new Set([l, ...(l.groupHistory ?? [])].filter((m) => !m.removedAt).map((m) => this.sources.label(m.source)))].join(', ');
    const charges = (l: Listing) => {
      const cover = chargesCover(l);
      return [cover.included.length && `${cover.included.join(', ')} compris`, cover.onTop.length && `${cover.onTop.join(', ')} en plus`].filter(Boolean).join(' · ') || undefined;
    };
    const sale = (l: Listing) => publicSaleLabel(l);
    const stage = (l: Listing) => (l.visit ? visitLabel(visitProgress(l.visit), l.transaction) : 'Pas encore suivi');

    this.groups = [
      {
        title: 'Prix',
        rows: [
          ...(all.some((l) => l.trueCost)
            ? row('Coût réel par mois', (l) => ({ text: l.trueCost ? `≈ ${price(l.trueCost.total)}` : '–', sub: l.trueCost?.estimated ? `dont ${price(l.trueCost.estimated)} estimés` : undefined }), (l) => l.trueCost?.total)
            : []),
          ...row(rent ? 'Loyer' : 'Prix', (l) => ({ text: price(l.price) }), (l) => l.price),
          ...row('Historique des prix', (l) => {
            const history = propertyPriceHistory(l);
            return history.length > 1 ? { text: '', lines: history.map((h) => `${date(h.date)} · ${price(h.price)}`) } : { text: '–' };
          }),
          ...row(LISTING_FIELDS.monthlyCharges.label, (l) => ({ text: l.monthlyCharges == null ? '–' : `${price(l.monthlyCharges)}/mois`, sub: charges(l) }), (l) => l.monthlyCharges, false, 'monthlyCharges'),
          ...row('Prix au m²', (l) => { const value = perSquareMeter(l); return { text: value ? `${price(value)}/m²` : '–' }; }, perSquareMeter),
          ...row('Autres annonces', (l) => ({ text: priceSpread(l, this.locale, this.sources.labelOf)?.text ?? '–' })),
          ...row(LISTING_FIELDS.publicSale.label, (l) => {
            const s = l.publicSale;
            const salePrice = publicSalePrice(l);
            const dates = s?.startAt && s.endAt ? `du ${date(s.startAt)} au ${date(s.endAt)}` : s?.endAt ? `jusqu’au ${date(s.endAt)}` : null;
            return { text: sale(l) ?? '–', sub: [dates, salePrice && `${salePrice.label} ${price(salePrice.value)}`].filter(Boolean).join(' · ') || undefined };
          }, undefined, false, 'publicSale'),
        ],
      },
      {
        title: 'Logement',
        rows: [
          ...row(LISTING_FIELDS.bedroomCount.label, (l) => ({ text: l.bedroomCount == null ? '–' : `${l.bedroomCount}` }), (l) => l.bedroomCount, true),
          ...row(LISTING_FIELDS.netHabitableSurface.label, (l) => ({ text: surface(l) ? `${surface(l)} m²` : '–' }), surface, true),
          ...row(LISTING_FIELDS.landSurface.label, (l) => ({ text: l.landSurface ? `${l.landSurface} m²` : '–' }), (l) => l.landSurface || null, true, 'landSurface'),
          ...row(LISTING_FIELDS.peb.label, (l) => ({ text: l.peb ?? '–' }), (l) => (pebRank(l) >= 0 ? pebRank(l) : null)),
          ...row(LISTING_FIELDS.heatingType.label, (l) => ({ text: label(HEATING_LABELS, l.heatingType) ?? '–' })),
          ...row(LISTING_FIELDS.floor.label, (l) => ({ text: floorLabel(l.floor) ?? '–' }), undefined, false, 'floor'),
          ...row(LISTING_FIELDS.hasLift.label, (l) => ({ text: yesNo(l.hasLift) }), undefined, false, 'hasLift'),
          ...row('Extérieur', (l) => ({ text: outside(l) })),
          ...row(LISTING_FIELDS.hasCellar.label, (l) => ({ text: yesNo(l.hasCellar) })),
          ...row(LISTING_FIELDS.isFurnished.label, (l) => ({ text: yesNo(l.isFurnished) }), undefined, false, 'isFurnished'),
          ...row(LISTING_FIELDS.hasLaundry.label, (l) => ({ text: yesNo(l.answers?.hasLaundry) }), undefined, false, 'hasLaundry'),
          ...row(LISTING_FIELDS.availabilityDate.label, (l) => ({ text: availabilityLabel(l, this.locale) ?? '–' }), undefined, false, 'availabilityDate'),
        ],
      },
      {
        title: 'Situation',
        rows: [
          ...destinations.flatMap(([id, name]) => {
            const preferred = this.preferred.get(id)?.length ? this.preferred.get(id)! : (['transit'] as CommuteMode[]);
            return row(name, (l) => trip(commute(l, id), preferred), (l) => minutes(commute(l, id), preferred[0]));
          }),
          ...row('Transports à proximité', (l) => chips(transitStops(l))),
          ...row('Commerces à proximité', (l) => chips(nearbyShops(l))),
        ],
      },
      {
        title: 'Où j’en suis',
        rows: [
          ...row('Étape', (l) => ({ text: stage(l), sub: l.visit ? visitWhen(l.visit, this.locale) ?? undefined : undefined })),
          ...row('Notes de visite', (l) => ({ text: visitNotes(l) })),
          ...row('Ma note', (l) => ({ text: l.ownerNote || '–' })),
          ...row('Agence', (l) => ({ text: l.agencyName ?? UNKNOWN_AGENCY, sub: sites(l) })),
          ...row('En ligne depuis', (l) => ({ text: date(onlineSince(l)) })),
          ...row('Mise à jour', (l) => ({ text: date(l.updatedAt) })),
        ],
      },
    ];
  }
}
