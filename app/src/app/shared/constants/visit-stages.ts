import { VisitStage } from '../models/listing.model';

/** In order, as the Visites tab groups them. Mirror of the server's VISIT_STAGES. */
export const VISIT_STAGES: { id: VisitStage; label: string; color: string }[] = [
  { id: 'a_contacter', label: 'À contacter', color: 'gray' },
  { id: 'contacte', label: 'Contacté', color: 'blue' },
  { id: 'visite_prevue', label: 'Visite prévue', color: 'purple' },
  { id: 'visite', label: 'Visité', color: 'amber' },
  { id: 'dossier', label: 'Dossier envoyé', color: 'orange' },
  { id: 'accepte', label: 'Accepté', color: 'green' },
  { id: 'refuse', label: 'Refusé', color: 'pink' },
  { id: 'abandon', label: 'Abandonné', color: 'gray' },
];

export const visitStage = (id: VisitStage | undefined) => VISIT_STAGES.find((s) => s.id === id) ?? VISIT_STAGES[0];
export const visitStageIndex = (id: VisitStage | undefined) => Math.max(0, VISIT_STAGES.findIndex((s) => s.id === id));
