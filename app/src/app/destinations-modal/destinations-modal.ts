import { HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Output } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Modal } from '../shared/modal/modal';
import { Destination } from '../shared/models/listing.model';
import { DestinationsService } from '../shared/services/destinations.service';

/** The places commute times are computed to (work, school…). */
@Component({
  selector: 'app-destinations-modal',
  imports: [FormsModule, Modal],
  templateUrl: './destinations-modal.html',
})
export class DestinationsModal {
  /** Commutes were recomputed: listings need reloading. */
  @Output() changed = new EventEmitter<void>();

  modalOpen = false;
  destinations: Destination[] = [];
  label = '';
  address = '';
  busy = false;
  error: string | null = null;

  constructor(private readonly destinationsService: DestinationsService) { }

  async openModal(): Promise<void> {
    this.modalOpen = true;
    this.error = null;
    this.destinations = await this.destinationsService.list();
  }

  closeModal(): void {
    this.modalOpen = false;
  }

  async add(form: NgForm): Promise<void> {
    if (form.invalid || this.busy) return;
    await this.run(async () => {
      await this.destinationsService.add(this.label.trim(), this.address.trim());
      this.label = this.address = '';
      form.resetForm();
    });
  }

  async remove(destination: Destination): Promise<void> {
    await this.run(() => this.destinationsService.remove(destination.id));
  }

  private async run(action: () => Promise<unknown>): Promise<void> {
    this.busy = true;
    this.error = null;
    try {
      await action();
      this.destinations = await this.destinationsService.list();
      this.changed.emit();
    } catch (error) {
      this.error = error instanceof HttpErrorResponse && typeof error.error?.message === 'string' ? error.error.message : 'Échec, réessaie.';
    } finally {
      this.busy = false;
    }
  }
}
