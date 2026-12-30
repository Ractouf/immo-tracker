import { ListingDetails, Visit, VisitStage } from '../models/listing.model';

export type VisitProgress = VisitStage | 'visite_prevue' | 'visite';

type Transaction = ListingDetails['transaction'];

const LABELS: Record<VisitProgress, string | Record<Transaction, string>> = {
  a_contacter: 'À contacter',
  contacte: 'Contacté',
  visite_prevue: 'Visite prévue',
  visite: 'Visité',
  dossier: { 'for-rent': 'Dossier envoyé', 'for-sale': 'Offre faite' },
  accepte: { 'for-rent': 'Accepté', 'for-sale': 'Offre acceptée' },
  refuse: { 'for-rent': 'Refusé', 'for-sale': 'Offre refusée' },
  abandon: 'Abandonné',
};

const PROGRESS_ORDER: VisitProgress[] = ['a_contacter', 'contacte', 'visite_prevue', 'visite', 'dossier', 'accepte', 'refuse', 'abandon'];

export function visitLabel(progress: VisitProgress, transaction: Transaction = 'for-sale'): string {
  const label = LABELS[progress];
  return typeof label === 'string' ? label : label[transaction];
}

export function nextAppointment(visit: Visit, now = new Date()): Visit['appointments'][number] | null {
  return visit.appointments.find((a) => a.at && new Date(a.at) >= now) ?? null;
}

export function lastAppointment(visit: Visit, now = new Date()): Visit['appointments'][number] | null {
  return visit.appointments.filter((a) => a.at && new Date(a.at) < now).at(-1) ?? null;
}

export function visitProgress(visit: Visit, now = new Date()): VisitProgress {
  if (visit.stage !== 'a_contacter' && visit.stage !== 'contacte') return visit.stage;
  if (nextAppointment(visit, now)) return 'visite_prevue';
  if (lastAppointment(visit, now)) return 'visite';
  return visit.stage;
}

export const visitProgressIndex = (progress: VisitProgress) => PROGRESS_ORDER.indexOf(progress);

export function formatVisitDate(at: string, locale: string): string {
  const date = new Date(at);
  const day = date.toLocaleDateString(locale, { weekday: 'short', day: '2-digit', month: '2-digit' });
  return at.includes('T') ? `${day} à ${date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}` : day;
}

export function visitWhen(visit: Visit, locale: string): string | null {
  const progress = visitProgress(visit);
  const at = progress === 'visite_prevue' ? nextAppointment(visit)?.at : progress === 'visite' ? lastAppointment(visit)?.at : null;
  if (!at) return null;
  const count = progress === 'visite' ? visit.appointments.filter((a) => a.at && a.at <= at).length : 0;
  return (count > 1 ? `${count}× · ` : '') + formatVisitDate(at, locale);
}
