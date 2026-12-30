import type { ChecklistTemplateItem, Listing } from '../../../server/src/listings/listing.type.ts';
import { summarize } from '../listings/listings.helper.ts';

const OPEN_STAGES = new Set(['a_contacter', 'contacte', 'dossier']);

export const hasOpenVisit = (l: Listing) => !!l.visit && OPEN_STAGES.has(l.visit.stage);

export const localMinute = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export function nextAppointment(l: Listing, now = new Date()): string | undefined {
  const at = localMinute(now);
  return (l.visit?.appointments ?? []).map((a) => a.at).filter((a): a is string => !!a && a >= at.slice(0, a.length)).sort()[0];
}

export function openVisits(listings: Listing[], templates: ChecklistTemplateItem[], now = new Date()) {
  return listings
    .filter(hasOpenVisit)
    .map((l) => ({
      ...summarize(l),
      nextAppointment: nextAppointment(l, now),
      appointments: l.visit!.appointments,
      checklist: visitChecklist(l, templates),
      stageSince: l.visit!.history.at(-1)?.date.slice(0, 10),
    }))
    .sort((a, b) => (a.nextAppointment ?? '\uffff').localeCompare(b.nextAppointment ?? '\uffff'));
}

export function visitChecklist(l: Listing, templates: ChecklistTemplateItem[]) {
  const entries = l.visit?.checklist ?? [];
  const kind = l.propertyType?.startsWith('APARTMENT') ? 'apartment' : 'house';
  const fromTemplates = templates
    .filter((t) => (t.transaction === 'all' || t.transaction === l.transaction) && (t.kind === 'all' || t.kind === kind))
    .map((t) => ({ label: t.label, done: entries.find((e) => e.templateId === t.id)?.done ?? false, templateId: t.id }));
  return [...fromTemplates, ...entries.filter((e) => !e.templateId)];
}
