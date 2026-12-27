import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { SaveState } from '../enums/save-state.enum';
import { ContactProfile } from '../models/listing.model';
import { ContactService } from '../services/contact.service';

@Component({
  selector: 'app-contact-profile-form',
  imports: [FormsModule],
  templateUrl: './contact-profile-form.html',
})
export class ContactProfileForm implements OnInit {
  @Input() submitLabel = 'Enregistrer';
  @Output() saved = new EventEmitter<ContactProfile>();

  readonly SaveState = SaveState;
  profile: ContactProfile | null = null;
  saveState = SaveState.Neutral;
  error: string | null = null;

  constructor(private readonly contactService: ContactService) { }

  async ngOnInit(): Promise<void> {
    try {
      this.profile = await this.contactService.get();
    } catch {
      this.error = 'Tes infos n’ont pas pu être chargées.';
    }
  }

  async save(form: NgForm): Promise<void> {
    if (!this.profile || form.invalid || this.saveState === SaveState.Loading) return;
    this.saveState = SaveState.Loading;
    this.error = null;
    try {
      this.profile = await this.contactService.save(this.profile);
      this.saveState = SaveState.Ok;
      this.saved.emit(this.profile);
    } catch {
      this.saveState = SaveState.Error;
      this.error = 'Échec, réessaie.';
    }
    setTimeout(() => (this.saveState = SaveState.Neutral), 1500);
  }
}
