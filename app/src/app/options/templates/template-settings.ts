import { Component, Input, OnInit } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ConfirmService } from '../../shared/confirm/confirm.service';
import { Dropdown } from '../../shared/dropdown/dropdown';
import { Modal } from '../../shared/modal/modal';
import { ChecklistTemplateItem } from '../../shared/models/listing.model';
import { QUESTION_CONDITIONS } from '@common/question-rules.helper';
import { KIND_ITEMS, TRANSACTION_ITEMS, TemplateService } from '../../shared/services/template.service';
import { Table } from '../../shared/table/table';
import { TableCellType } from '../../shared/table/table.enum';
import { TableOption } from '../../shared/table/table.model';
import { TableActionEvent, TableAttribute } from '../../shared/table/table.type';

type Row = ChecklistTemplateItem & { transactionLabel: string; kindLabel: string; missingLabel: string };

const ALL_COLOR = 'gray';

export interface TemplateTexts {
  title: string;
  item: string;
  add: string;
  create: string;
  edit: string;
  removeTitle: string;
  removeText: string;
  conditions?: boolean;
}

@Component({
  selector: 'app-template-settings',
  imports: [FormsModule, Dropdown, Modal, Table],
  templateUrl: './template-settings.html',
})
export class TemplateSettings implements OnInit {
  @Input({ required: true }) service!: TemplateService;
  @Input({ required: true }) texts!: TemplateTexts;

  readonly transactionItems = TRANSACTION_ITEMS;
  readonly kindItems = KIND_ITEMS;
  readonly conditionItems = Object.entries(QUESTION_CONDITIONS).map(([id, c]) => ({ id, value: c.label }));
  attributes: TableAttribute[] = [];
  private readonly badges: TableAttribute[] = [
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

  constructor(private readonly confirm: ConfirmService) { }

  async ngOnInit(): Promise<void> {
    this.attributes = [
      { name: 'label', label: this.texts.item, type: TableCellType.Text, classes: ['whitespace-normal'] },
      ...this.badges,
      ...(this.texts.conditions ? [{ name: 'missingLabel', label: 'Si l’annonce ne précise pas', type: TableCellType.Text }] : []),
    ];
    await this.load();
  }

  edit(item?: ChecklistTemplateItem): void {
    this.error = null;
    this.draft = item ? { id: item.id, label: item.label, transaction: item.transaction, kind: item.kind, missing: item.missing } : { label: '', transaction: 'all', kind: 'all' };
  }

  async onAction({ action, item }: TableActionEvent<Row>): Promise<void> {
    if (action.label !== 'Supprimer') return this.edit(item);
    if (!(await this.confirm.confirm(this.texts.removeTitle, this.texts.removeText, 'danger', 'Supprimer'))) return;
    await this.service.remove(item.id);
    await this.load();
  }

  async save(form: NgForm): Promise<void> {
    if (!this.draft || form.invalid || this.busy) return;
    this.busy = true;
    this.error = null;
    try {
      await this.service.save({ ...this.draft, label: this.draft.label.trim() });
      await this.load();
      this.draft = null;
    } catch {
      this.error = 'Échec, réessaie.';
    } finally {
      this.busy = false;
    }
  }

  private async load(): Promise<void> {
    const items = await this.service.list();
    this.rows = items.map((i) => ({
      ...i,
      transactionLabel: TRANSACTION_ITEMS.find((t) => t.id === i.transaction)!.value,
      kindLabel: KIND_ITEMS.find((k) => k.id === i.kind)!.value,
      missingLabel: i.missing ? QUESTION_CONDITIONS[i.missing].label : '',
    }));
  }
}
