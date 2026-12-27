import { Component, DestroyRef, Inject, LOCALE_ID, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EmptyState } from '../shared/empty-state/empty-state';
import { Listing } from '../shared/models/listing.model';
import { PageHeader } from '../shared/page-header/page-header';
import { PEB_ORDER } from '../shared/peb-badge/peb-badge';
import { formatMinutes } from '../shared/pipes/minutes.pipe';
import { PricePipe, formatPrice } from '../shared/pipes/price.pipe';
import { ListingsStore } from '../shared/services/listings-store.service';
import { contactQuestions } from '../shared/utils/contact-message';

interface Cell {
  text: string;
  sub?: string;
  best?: boolean;
}

interface CompareRow {
  label: string;
  cells: Cell[];
}

const MAX = 4;
const yesNo = (value: boolean | null | undefined) => (value == null ? '–' : value ? 'Oui' : 'Non');

function placeOf(listing: Listing): string {
  const street = [listing.street, listing.street && listing.houseNumber].filter(Boolean).join(' ');
  return [street, [listing.postalCode, listing.locality].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}

@Component({
  selector: 'app-compare-page',
  imports: [EmptyState, PageHeader, PricePipe],
  templateUrl: './compare-page.html',
})
export class ComparePage implements OnInit {
  readonly max = MAX;
  yes: Listing[] = [];
  maybe: Listing[] = [];
  selected: Listing[] = [];
  groups: { title: string; rows: CompareRow[] }[] = [];
  private ids: string[] | null = null;

  constructor(
    readonly store: ListingsStore,
    private readonly destroyRef: DestroyRef,
    @Inject(LOCALE_ID) private readonly locale: string,
  ) { }

  readonly placeOf = placeOf;

  ngOnInit(): void {
    this.store.changes.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh());
    void this.store.loadAll();
  }

  refresh(): void {
    this.yes = this.live(this.store.lists.oui);
    this.maybe = this.live(this.store.lists.peutetre);
    if (!this.ids && this.yes.length) this.ids = this.yes.slice(0, 3).map((l) => l.id);
    this.selected = (this.ids ?? []).map((id) => [...this.yes, ...this.maybe].find((l) => l.id === id)).filter((l): l is Listing => !!l);
    this.build();
  }

  isSelected(listing: Listing): boolean {
    return this.selected.includes(listing);
  }

  toggle(id: string): void {
    const ids = this.ids ?? [];
    this.ids = ids.includes(id) ? ids.filter((i) => i !== id) : ids.length < MAX ? [...ids, id] : ids;
    this.refresh();
  }

  private live(listings: Listing[]): Listing[] {
    return this.store.visible(listings).filter((l) => !l.removedAt);
  }

  private build(): void {
    const all = this.selected;
    const row = (label: string, cell: (l: Listing) => Omit<Cell, 'best'>, value?: (l: Listing) => number | null | undefined, higher = false): CompareRow => {
      const values = all.map((l) => value?.(l) ?? null);
      const known = values.filter((v): v is number => v !== null);
      const best = known.length > 1 && new Set(known).size > 1 ? (higher ? Math.max(...known) : Math.min(...known)) : null;
      return { label, cells: all.map((l, i) => ({ ...cell(l), best: best !== null && values[i] === best })) };
    };
    const rent = all.every((l) => l.transaction === 'for-rent');
    const price = (value: number | null | undefined) => formatPrice(value, this.locale);
    const surface = (l: Listing) => l.netHabitableSurface;
    const perSquareMeter = (l: Listing) => (l.price && l.netHabitableSurface ? l.price / l.netHabitableSurface : null);
    const pebRank = (l: Listing) => (l.peb ? PEB_ORDER.findIndex((p) => p === l.peb) : -1);
    const destinations = [...new Map(all.flatMap((l) => l.commute ?? []).map((c) => [c.destinationId, c.label])).entries()];
    const commute = (l: Listing, id: string) => l.commute?.find((c) => c.destinationId === id);
    const market = (l: Listing) => l.shops?.supermarkets[0];
    const visitNotes = (l: Listing) => l.visit?.appointments.map((a) => a.notes).filter(Boolean).join(' ') || '–';
    const outside = (l: Listing) => [l.hasTerrace && `Terrasse${l.terraceSurface ? ` ${l.terraceSurface} m²` : ''}`, l.hasGarden && 'Jardin'].filter(Boolean).join(', ') || '–';

    this.groups = [
      {
        title: 'Prix',
        rows: [
          ...(all.some((l) => l.trueCost)
            ? [row('Coût réel par mois', (l) => ({ text: l.trueCost ? `≈ ${price(l.trueCost.total)}` : '–', sub: l.trueCost?.estimated ? `dont ${price(l.trueCost.estimated)} estimés` : undefined }), (l) => l.trueCost?.total)]
            : []),
          row(rent ? 'Loyer' : 'Prix', (l) => ({ text: price(l.price) }), (l) => l.price),
          row('Prix au m²', (l) => { const value = perSquareMeter(l); return { text: value ? `${price(value)}/m²` : '–' }; }, perSquareMeter),
        ],
      },
      {
        title: 'Logement',
        rows: [
          row('Surface', (l) => ({ text: surface(l) ? `${surface(l)} m²` : '–' }), surface, true),
          row('PEB', (l) => ({ text: l.peb ?? '–' }), (l) => (pebRank(l) >= 0 ? pebRank(l) : null)),
          row('Étage', (l) => ({ text: l.floor == null ? '–' : l.floor === 0 ? 'Rez-de-chaussée' : `${l.floor}${l.floor === 1 ? 'er' : 'e'}` })),
          row('Ascenseur', (l) => ({ text: yesNo(l.hasLift) })),
          row('Extérieur', (l) => ({ text: outside(l) })),
          row('Cave', (l) => ({ text: yesNo(l.hasCellar) })),
        ],
      },
      {
        title: 'Situation',
        rows: [
          ...destinations.map(([id, label]) =>
            row(`${label}, en transports`, (l) => ({ text: formatMinutes(commute(l, id)?.transitMinutes), sub: commute(l, id)?.transitLines.join(' → ') }), (l) => commute(l, id)?.transitMinutes)),
          row('Arrêt le plus proche', (l) => ({ text: formatMinutes(l.transit?.nearestWalkMinutes) }), (l) => l.transit?.nearestWalkMinutes),
          row('Supermarché', (l) => ({ text: formatMinutes(market(l)?.walkMinutes), sub: market(l)?.name }), (l) => market(l)?.walkMinutes),
        ],
      },
      {
        title: 'Où j’en suis',
        rows: [
          row('Notes de visite', (l) => ({ text: visitNotes(l) })),
          row('Encore à demander', (l) => {
            const questions = contactQuestions(l).filter((q) => q.selected);
            return { text: questions.length ? `${questions.length} question${questions.length > 1 ? 's' : ''}` : 'Rien', sub: questions.map((q) => q.text).join(' ') };
          }),
        ],
      },
    ];
  }
}
