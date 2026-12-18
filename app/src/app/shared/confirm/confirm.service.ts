import { Injectable } from '@angular/core';

export type ConfirmColor = 'danger' | 'info';

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  display = false;
  headline = '';
  details = '';
  action = '';
  cancel = '';
  color: ConfirmColor = 'danger';

  private resolve?: (confirmed: boolean) => void;

  confirm(headline: string, details: string, color: ConfirmColor = 'danger', action = 'OK', cancel = 'Annuler'): Promise<boolean> {
    Object.assign(this, { headline, details, color, action, cancel, display: true });
    return new Promise((resolve) => (this.resolve = resolve));
  }

  answer(confirmed: boolean): void {
    this.display = false;
    this.resolve?.(confirmed);
  }
}
