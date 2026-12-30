import { randomUUID } from 'crypto';
import { DEFAULT_CHECKLIST } from '../../checklist/checklist.service';
import type { Appointment, ChecklistItem, ChecklistTemplateItem, Listing, Visit, VisitPatch, VisitStage } from '../listing.type';

export const VISIT_STAGES: VisitStage[] = ['a_contacter', 'contacte', 'dossier', 'accepte', 'refuse', 'abandon'];
export const OPEN_STAGES = new Set<VisitStage>(['a_contacter', 'contacte', 'dossier']);

type ChecklistListing = Pick<Listing, 'ownerNote' | 'transaction' | 'propertyType'>;

export function appliesTo(item: ChecklistTemplateItem, listing: Pick<Listing, 'transaction' | 'propertyType'>): boolean {
  const kind = listing.propertyType?.startsWith('APARTMENT') ? 'apartment' : 'house';
  return (item.transaction === 'all' || item.transaction === listing.transaction) && (item.kind === 'all' || item.kind === kind);
}

export function startChecklist(listing: ChecklistListing, templates: ChecklistTemplateItem[]): ChecklistItem[] {
  const covered = templates.filter((t) => appliesTo(t, listing)).map((t) => t.label.toLowerCase());
  const items: ChecklistItem[] = [];
  for (const point of notePoints(listing.ownerNote)) {
    if (covered.some((label) => label.includes(point.toLowerCase()))) continue;
    const label = `À vérifier : ${point}`;
    if (!items.some((i) => i.label === label)) items.push({ label, done: false });
  }
  return items;
}

export function notePoints(note: string | null | undefined): string[] {
  const points: string[] = [];
  for (const [, list] of (note ?? '').matchAll(/(?:À vérifier|Flou)\s*:\s*([^.]*(?:\.\d[^.]*)*)/g)) {
    let depth = 0;
    let current = '';
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      depth += c === '(' ? 1 : c === ')' ? -1 : 0;
      const rest = list.slice(i);
      const cut = depth === 0 && (c === ',' || c === ';' ? 1 : /^ et /.test(rest) ? 4 : 0);
      if (cut) {
        points.push(current);
        current = '';
        i += cut - 1;
      } else current += c;
    }
    points.push(current);
  }
  return [...new Set(points.map((p) => p.trim().replace(/\s+/g, ' ')).filter(Boolean))];
}

export function applyVisitPatch(current: Visit | null | undefined, patch: VisitPatch | null, listing: ChecklistListing, now: string, templates: ChecklistTemplateItem[]): Visit | null {
  if (patch === null) return null;
  const base: Visit = current ?? { stage: 'a_contacter', checklist: startChecklist(listing, templates), appointments: [], history: [{ stage: 'a_contacter', date: now }] };
  const appointments = patch.appointments !== undefined ? cleanAppointments(patch.appointments) : base.appointments;
  const requested = patch.stage && VISIT_STAGES.includes(patch.stage) ? patch.stage : base.stage;
  const stage = requested === 'a_contacter' && appointments.length > base.appointments.length ? 'contacte' : requested;
  return {
    stage,
    checklist: patch.checklist !== undefined ? cleanChecklist(patch.checklist) : base.checklist,
    appointments,
    history: stage !== base.stage ? [...base.history, { stage, date: now }] : base.history,
  };
}

type LegacyVisit = { stage: string; at?: string | null; notes?: string | null; checklist: ChecklistItem[]; history: { stage: string; date: string }[] };

const DEFAULT_IDS = new Map(DEFAULT_CHECKLIST.map((t) => [t.label, t.id]));

export const hasLegacyChecklist = (visit: Visit): boolean => visit.checklist.some((i) => !i.templateId && DEFAULT_IDS.has(i.label));

export function upgradeChecklist(checklist: ChecklistItem[]): ChecklistItem[] {
  return checklist
    .map((i) => (!i.templateId && DEFAULT_IDS.has(i.label) ? { ...i, templateId: DEFAULT_IDS.get(i.label) } : i))
    .filter((i) => !i.templateId || i.done);
}

export function upgradeVisit(visit: Visit | LegacyVisit): Visit {
  if ('appointments' in visit) return { ...visit, checklist: upgradeChecklist(visit.checklist) };
  const stage = (s: string): VisitStage => (s === 'visite_prevue' || s === 'visite' ? 'contacte' : (s as VisitStage));
  return {
    stage: stage(visit.stage),
    checklist: upgradeChecklist(visit.checklist),
    appointments: visit.at || visit.notes ? [{ id: randomUUID(), at: visit.at ?? null, notes: visit.notes ?? null }] : [],
    history: visit.history.map((h) => ({ ...h, stage: stage(h.stage) })),
  };
}

function validDate(value: unknown): string | null {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(value) ? value : null;
}

function cleanAppointments(items: unknown): Appointment[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((i) => ({
      id: typeof i?.id === 'string' && i.id ? i.id : randomUUID(),
      at: validDate(i?.at),
      notes: typeof i?.notes === 'string' && i.notes.trim() ? i.notes.trim() : null,
    }))
    .sort((a, b) => (a.at ?? '￿').localeCompare(b.at ?? '￿'));
}

function cleanChecklist(items: unknown): ChecklistItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((i): i is ChecklistItem => typeof i?.label === 'string' && i.label.trim() !== '')
    .map((i) => ({
      label: i.label.trim(),
      done: i.done === true,
      ...(typeof i.templateId === 'string' && i.templateId ? { templateId: i.templateId } : {}),
    }))
    .filter((i) => !i.templateId || i.done);
}
