import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ConfirmService } from '../../shared/confirm/confirm.service';
import { Dropdown } from '../../shared/dropdown/dropdown';
import { Modal } from '../../shared/modal/modal';
import { CommuteMode, Destination } from '../../shared/models/listing.model';
import { Table } from '../../shared/table/table';
import { TableCellType } from '../../shared/table/table.enum';
import { TableOption } from '../../shared/table/table.model';
import { TableActionEvent, TableAttribute } from '../../shared/table/table.type';
import { COMMUTE_MODE_ITEMS, DestinationsService, Place } from './destinations.service';

@Component({
  selector: 'app-destinations-settings',
  imports: [FormsModule, Modal, Table, Dropdown],
  templateUrl: './destinations-settings.html',
})
export class DestinationsSettings implements OnInit {
  readonly attributes: TableAttribute[] = [
    { name: 'label', label: 'Nom', type: TableCellType.Text },
    { name: 'address', label: 'Adresse', type: TableCellType.Text },
    { name: 'preferredLabel', label: 'Transport préféré', type: TableCellType.Text },
  ];
  readonly modeItems = COMMUTE_MODE_ITEMS;
  readonly options = new TableOption({
    hidePagination: true,
    actions: [
      { label: 'Modifier', icon: 'pen-to-square' },
      { label: 'Supprimer', icon: 'trash', color: 'red' },
    ],
  });

  destinations: (Destination & { preferredLabel: string })[] = [];
  draft: { id?: string; label: string; address: string | null; preferred: CommuteMode[] } | null = null;
  places: (Place & { id: string })[] = [];
  searching = false;
  busy = false;
  private searchTimeout?: ReturnType<typeof setTimeout>;
  error: string | null = null;

  constructor(
    private readonly destinationsService: DestinationsService,
    private readonly confirm: ConfirmService,
  ) { }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    this.destinations = (await this.destinationsService.list()).map((d) => ({
      ...d,
      preferredLabel: COMMUTE_MODE_ITEMS.filter((m) => d.preferred?.includes(m.id)).map((m) => m.value).join(', '),
    }));
  }

  edit(destination?: Destination): void {
    this.error = null;
    this.draft = destination
      ? { id: destination.id, label: destination.label, address: destination.address, preferred: [...(destination.preferred ?? [])] }
      : { label: '', address: null, preferred: [] };
    this.places = destination ? [{ id: destination.address, address: destination.address, lat: destination.lat, lon: destination.lon }] : [];
  }

  searchAddress(query: string): void {
    clearTimeout(this.searchTimeout);
    this.searchTimeout = setTimeout(async () => {
      this.searching = true;
      try {
        const found = await this.destinationsService.search(query);
        const selected = this.places.find((p) => p.id === this.draft?.address);
        this.places = [...(selected ? [selected] : []), ...found.filter((p) => p.address !== selected?.address).map((p) => ({ ...p, id: p.address }))];
      } finally {
        this.searching = false;
      }
    }, 400);
  }

  async onAction({ action, item }: TableActionEvent<Destination>): Promise<void> {
    if (action.label !== 'Supprimer') return this.edit(item);
    if (!(await this.confirm.confirm(`Supprimer « ${item.label} » ?`, 'Ce trajet ne sera plus calculé pour les annonces.', 'danger', 'Supprimer'))) return;
    await this.destinationsService.remove(item.id);
    await this.load();
  }

  async save(form: NgForm): Promise<void> {
    if (!this.draft || form.invalid || this.busy) return;
    const { id, label } = this.draft;
    const place = this.places.find((p) => p.id === this.draft?.address);
    if (!place) return;
    const destination = { label: label.trim(), address: place.address, lat: place.lat, lon: place.lon, preferred: this.draft.preferred ?? [] };
    this.busy = true;
    this.error = null;
    try {
      if (id) await this.destinationsService.update({ id, ...destination });
      else await this.destinationsService.add(destination);
      await this.load();
      this.draft = null;
    } catch (error) {
      this.error = error instanceof HttpErrorResponse && typeof error.error?.message === 'string' ? error.error.message : 'Échec, réessaie.';
    } finally {
      this.busy = false;
    }
  }
}
