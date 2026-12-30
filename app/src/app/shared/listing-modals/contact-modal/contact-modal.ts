import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ContactProfileForm } from '../../contact-profile-form/contact-profile-form';
import { SaveState } from '../../enums/save-state.enum';
import { Modal } from '../../modal/modal';
import { ContactProfile, Listing } from '../../models/listing.model';
import { PricePipe } from '../../pipes/price.pipe';
import { ContactService } from '../../services/contact.service';
import { SourcesService } from '../../services/sources.service';
import { isAsked } from '@common/question-rules.helper';
import { appliesTo } from '@common/visit-rules.helper';
import { QuestionsService } from '../../services/questions.service';
import { contactAds, contactMessage } from '../../utils/contact-message';

interface ContactQuestion {
  text: string;
  selected: boolean;
}

@Component({
  selector: 'app-contact-modal',
  imports: [ContactProfileForm, FormsModule, Modal, PricePipe],
  templateUrl: './contact-modal.html',
})
export class ContactModal implements OnInit {
  @Input({ required: true }) listing!: Listing;
  @Output() close = new EventEmitter<void>();
  @Output() contacted = new EventEmitter<void>();

  readonly SaveState = SaveState;
  ads: Listing[] = [];
  ad!: Listing;
  questions: ContactQuestion[] = [];
  profile: ContactProfile = { name: '', phone: '', situation: '', availability: '' };
  step: 'loading' | 'profile' | 'message' = 'loading';
  message = '';
  edited = false;
  copyState = SaveState.Neutral;
  error: string | null = null;

  constructor(
    private readonly contactService: ContactService,
    private readonly questionsService: QuestionsService,
    readonly sources: SourcesService,
  ) { }

  async ngOnInit(): Promise<void> {
    this.ads = contactAds(this.listing);
    this.ad = this.ads[0];
    this.write();
    try {
      const [profile, questions] = await Promise.all([this.contactService.get(), this.questionsService.list()]);
      this.profile = profile;
      this.questions = questions.filter((q) => appliesTo(q, this.listing) && isAsked(q, this.listing)).map((q) => ({ text: q.label, selected: !!q.missing }));
      this.write();
      this.step = this.profile.name && this.profile.phone ? 'message' : 'profile';
    } catch {
      this.error = 'Tes infos n’ont pas pu être chargées.';
      this.step = 'message';
    }
  }

  get canMarkContacted(): boolean {
    return !this.listing.visit || this.listing.visit.stage === 'a_contacter';
  }

  write(): void {
    this.edited = false;
    this.message = contactMessage(this.ad, this.sources.label(this.ad.source), this.profile, this.questions.filter((q) => q.selected).map((q) => q.text));
  }

  selectAd(ad: Listing): void {
    if (this.edited) return;
    this.ad = ad;
    this.write();
  }

  useProfile(profile: ContactProfile): void {
    this.profile = profile;
    this.write();
    this.step = 'message';
  }

  async copy(area: HTMLTextAreaElement): Promise<void> {
    this.error = null;
    try {
      await navigator.clipboard.writeText(this.message);
      this.copyState = SaveState.Ok;
      setTimeout(() => (this.copyState = SaveState.Neutral), 1500);
    } catch {
      area.focus();
      area.select();
      this.error = 'La copie a échoué : le message est sélectionné, copie-le avec Ctrl+C.';
    }
  }
}
