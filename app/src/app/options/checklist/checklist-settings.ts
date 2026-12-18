import { Component, OnInit } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ConfirmService } from '../../shared/confirm/confirm.service';
import { Dropdown } from '../../shared/dropdown/dropdown';
import { Modal } from '../../shared/modal/modal';
import { ChecklistTemplateItem } from '../../shared/models/listing.model';
import { ChecklistService, KIND_ITEMS, TRANSACTION_ITEMS } from '../../shared/services/checklist.service';
import { Table } from '../../shared/table/table';
import { TableCellType } from '../../shared/table/table.enum';
import { TableOption } from '../../shared/table/table.model';
import { TableActionEvent, TableAttribute } from '../../shared/table/table.type';

type Row = ChecklistTemplateItem & { transactionLabel: string; kindLabel: string };

const ALL_COLOR = 'gray';

@Component({
  selector: 'app-checklist-settings',
  imports: [FormsModule, Dropdown, Modal, Table],
  templateUrl: './checklist-settings.html',
})
export class ChecklistSettings implements OnInit {
  readonly transactionItems = TRANSACTION_ITEMS;
  readonly kindItems = KIND_ITEMS;
  readonly attributes: TableAttribute[] = [
    { name: 'label', label: 'Point', type: TableCellType.Text },
    { name: 'transactionLabel', label: 'Transaction', type: TableCellType.Badge, options: { color: (v: string) => (v === TRANSACTION_ITEMS[0].value ? ALL_COLOR : 'blue') } },
    { name: 'kindLabel', label: 'Type de bien', type: TableCellType.Badge, options: { color: (v: string) => (v === KIND_ITEMS[0].value ? ALL_COLOR : 'purple') } },
  ];
  readonly options = new TableOption({
    hidePagination: true,
    actions: [
      { label: 'Modifier', icon: 'pen-to-square' },
      { label: 'Supprimer', icon: 'trash', color: 'red' },
    ],
  });

  rows: Row[] = [];
  draft: Omit<ChecklistTemplateItem, 'id'> & { id?: string } | null = null;
  busy = false;
  error: string | null = null;

  constructor(
    private readonly checklistService: ChecklistService,
    private readonly confirm: ConfirmService,
  ) { }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  edit(item?: ChecklistTemplateItem): void {
    this.error = null;
    this.draft = item ? { id: item.id, label: item.label, transaction: item.transaction, kind: item.kind } : { label: '', transaction: 'all', kind: 'all' };
  }

  async onAction({ action, item }: TableActionEvent<Row>): Promise<void> {
    if (action.label === 'Modifier') return this.edit(item);
    if (!(await this.confirm.confirm('Supprimer ce point ?', 'Il disparaîtra de la checklist de toutes les visites.', 'danger', 'Supprimer'))) return;
    await this.checklistService.remove(item.id);
    await this.load();
  }

  async save(form: NgForm): Promise<void> {
    if (!this.draft || form.invalid || this.busy) return;
    this.busy = true;
    this.error = null;
    try {
      await this.checklistService.save({ ...this.draft, label: this.draft.label.trim() });
      await this.load();
      this.draft = null;
    } catch {
      this.error = 'Échec, réessaie.';
    } finally {
      this.busy = false;
    }
  }

  private async load(): Promise<void> {
    const items = await this.checklistService.list();
    this.rows = items.map((i) => ({
      ...i,
      transactionLabel: TRANSACTION_ITEMS.find((t) => t.id === i.transaction)!.value,
      kindLabel: KIND_ITEMS.find((k) => k.id === i.kind)!.value,
    }));
  }
}
