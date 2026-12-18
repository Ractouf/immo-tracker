import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Destination } from '../../shared/models/listing.model';
import { DestinationsService } from './destinations.service';

@Component({
  selector: 'app-destinations-settings',
  imports: [FormsModule],
  templateUrl: './destinations-settings.html',
})
export class DestinationsSettings implements OnInit {
  destinations: Destination[] = [];
  label = '';
  address = '';
  busy = false;
  error: string | null = null;

  constructor(private readonly destinationsService: DestinationsService) { }

  async ngOnInit(): Promise<void> {
    this.destinations = await this.destinationsService.list();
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
    } catch (error) {
      this.error = error instanceof HttpErrorResponse && typeof error.error?.message === 'string' ? error.error.message : 'Échec, réessaie.';
    } finally {
      this.busy = false;
    }
  }
}
