import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { VISIT_STAGES } from '../../shared/constants/visit-stages';
import { ChecklistItem, Visit, VisitPatch, VisitStage } from '../../shared/models/listing.model';

/** Stage, visit date, checklist and notes of one flat. Every change is saved at once. */
@Component({
  selector: 'app-visit-panel',
  imports: [FormsModule],
  templateUrl: './visit-panel.html',
})
export class VisitPanel {
  @Input({ required: true })
  set visit(value: Visit) {
    this._visit = value;
    this.notesDraft = value.notes ?? '';
  }
  @Output() visitChange = new EventEmitter<VisitPatch | null>();

  readonly stages = VISIT_STAGES;
  notesDraft = '';
  newItem = '';
  private _visit!: Visit;

  get visit(): Visit {
    return this._visit;
  }

  get doneCount(): number {
    return this.visit.checklist.filter((i) => i.done).length;
  }

  setStage(stage: VisitStage): void {
    if (stage !== this.visit.stage) this.visitChange.emit({ stage });
  }

  setDate(value: string): void {
    if ((value || null) !== this.visit.at) this.visitChange.emit({ at: value || null });
  }

  toggle(index: number): void {
    this.saveChecklist(this.visit.checklist.map((item, i) => (i === index ? { ...item, done: !item.done } : item)));
  }

  setItemNote(index: number, note: string): void {
    const current = this.visit.checklist[index];
    if ((current.note ?? '') === note.trim()) return;
    this.saveChecklist(this.visit.checklist.map((item, i) => (i === index ? { ...item, note: note.trim() || undefined } : item)));
  }

  remove(index: number): void {
    this.saveChecklist(this.visit.checklist.filter((_, i) => i !== index));
  }

  add(): void {
    const label = this.newItem.trim();
    if (!label) return;
    this.newItem = '';
    this.saveChecklist([...this.visit.checklist, { label, done: false }]);
  }

  saveNotes(): void {
    const notes = this.notesDraft.trim() || null;
    if (notes !== this.visit.notes) this.visitChange.emit({ notes });
  }

  /** Asked inside the panel: browser confirm() boxes don't show in every browser (the Claude app's one cancels them). */
  confirmingStop = false;

  stop(): void {
    this.confirmingStop = false;
    this.visitChange.emit(null);
  }

  private saveChecklist(checklist: ChecklistItem[]): void {
    this.visitChange.emit({ checklist });
  }
}
