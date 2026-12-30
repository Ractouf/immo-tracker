import type { Listing, VisitPatch, VisitStage } from '../../../server/src/listings/listing.type.ts';
import { listChecklist } from '../checklist/checklist.service.ts';
import { findListing, updateListing } from '../listings/listings.service.ts';
import { visitChecklist } from './visits.helper.ts';

export const VISIT_STAGES = ['a_contacter', 'contacte', 'dossier', 'accepte', 'refuse', 'abandon'] as const satisfies readonly VisitStage[];

export async function followed(id: string): Promise<Listing> {
  const listing = await findListing(id);
  if (!listing.visit) throw new Error(`${id} is not followed for a visit: use set_visit first`);
  return listing;
}

export async function saveVisit(listing: Listing, patch: VisitPatch) {
  const saved = await updateListing(listing.id, { visit: patch });
  return { id: listing.id, stage: saved.visit?.stage, appointments: saved.visit?.appointments, checklist: saved.visit ? visitChecklist(saved, await listChecklist()) : undefined };
}
