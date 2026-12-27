import { Component, EventEmitter, Inject, Input, LOCALE_ID, OnChanges, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmService } from '../../shared/confirm/confirm.service';
import { Dropdown } from '../../shared/dropdown/dropdown';
import { VISIT_STAGES, formatVisitDate, visitLabel } from '../../shared/constants/visit-stages';
import { Appointment, ChecklistItem, ChecklistTemplateItem, Listing, Visit, VisitPatch, VisitStage } from '../../shared/models/listing.model';
import { appliesTo } from '../../shared/services/checklist.service';
import { randomId } from '../../shared/utils/random-id';

interface ChecklistRow {
  label: string;
  done: boolean;
  templateId?: string;
  entry?: ChecklistItem;
}

@Component({
  selector: 'app-visit-panel',
  imports: [FormsModule, Dropdown],
  templateUrl: './visit-panel.html',
})
export class VisitPanel implements OnChanges {
  @Input({ required: true }) listing!: Listing;
  @Input() templates: ChecklistTemplateItem[] = [];
  @Output() visitChange = new EventEmitter<VisitPatch>();

  stageItems: { id: VisitStage; value: string }[] = [];
  checklist: ChecklistRow[] = [];
  readonly open = new Set<string>();
  readonly noting = new Set<string>();
  newItem = '';

  constructor(
    private readonly confirm: ConfirmService,
    @Inject(LOCALE_ID) private readonly locale: string,
  ) {}

  get visit(): Visit {
    return this.listing.visit!;
  }

  ngOnChanges(): void {
    this.stageItems = VISIT_STAGES.map((id) => ({ id, value: visitLabel(id, this.listing.transaction) }));
    const entries = this.visit.checklist;
    const fromTemplates = this.templates
      .filter((t) => appliesTo(t, this.listing))
      .map((t): ChecklistRow => {
        const entry = entries.find((e) => e.templateId === t.id);
        return { label: t.label, done: entry?.done ?? false, templateId: t.id, entry };
      });
    const own = entries.filter((e) => !e.templateId).map((e): ChecklistRow => ({ ...e, entry: e }));
    this.checklist = [...fromTemplates, ...own];
  }

  get doneCount(): number {
    return this.checklist.filter((i) => i.done).length;
  }

  when(appointment: Appointment): string {
    return appointment.at ? formatVisitDate(appointment.at, this.locale) : '';
  }

  saveNotes(index: number, value: string): void {
    const notes = value.trim() || null;
    if (!notes) this.noting.delete(this.visit.appointments[index].id);
    this.setAppointment(index, { notes });
  }

  toggleOpen(id: string): void {
    if (!this.open.delete(id)) this.open.add(id);
  }

  isPast(appointment: Appointment): boolean {
    return !!appointment.at && new Date(appointment.at) < new Date();
  }

  setStage(stage: VisitStage): void {
    if (stage !== this.visit.stage) this.visitChange.emit({ stage });
  }

  addAppointment(): void {
    const id = randomId();
    this.open.add(id);
    this.saveAppointments([...this.visit.appointments, { id, at: null, notes: null }]);
  }

  setAppointment(index: number, change: Partial<Appointment>): void {
    const current = this.visit.appointments[index];
    if (Object.entries(change).every(([key, value]) => current[key as keyof Appointment] === value)) return;
    this.saveAppointments(this.visit.appointments.map((a, i) => (i === index ? { ...a, ...change } : a)));
  }

  async removeAppointment(index: number): Promise<void> {
    const appointment = this.visit.appointments[index];
    if ((appointment.at || appointment.notes) && !(await this.confirm.confirm('Supprimer cette visite ?', 'Sa date et ses notes seront supprimées.', 'danger', 'Supprimer'))) return;
    this.saveAppointments(this.visit.appointments.filter((_, i) => i !== index));
  }

  toggle(row: ChecklistRow): void {
    this.updateRow(row, { done: !row.done });
  }

  remove(row: ChecklistRow): void {
    this.saveChecklist(this.visit.checklist.filter((e) => e !== row.entry));
  }

  private updateRow(row: ChecklistRow, change: Partial<ChecklistItem>): void {
    const { entry, ...item } = row;
    const updated: ChecklistItem = { ...item, ...change };
    this.saveChecklist(entry ? this.visit.checklist.map((e) => (e === entry ? updated : e)) : [...this.visit.checklist, updated]);
  }

  add(): void {
    const label = this.newItem.trim();
    if (!label) return;
    this.newItem = '';
    this.saveChecklist([...this.visit.checklist, { label, done: false }]);
  }

  private saveAppointments(appointments: Appointment[]): void {
    this.visitChange.emit({ appointments });
  }

  private saveChecklist(checklist: ChecklistItem[]): void {
    this.visitChange.emit({ checklist });
  }
}
