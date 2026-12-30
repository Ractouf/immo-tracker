export const VISIT_STAGES = ['a_contacter', 'contacte', 'dossier', 'accepte', 'refuse', 'abandon'] as const;

export type VisitStage = (typeof VISIT_STAGES)[number];

export const OPEN_STAGES = new Set<VisitStage>(['a_contacter', 'contacte', 'dossier']);

interface ChecklistTemplate {
  id: string;
  label: string;
  transaction: string;
  kind: string;
}

interface ChecklistEntry {
  label: string;
  done: boolean;
  templateId?: string;
}

interface ChecklistListing {
  transaction?: string | null;
  propertyType?: string | null;
}

export function appliesTo(item: ChecklistTemplate, listing: ChecklistListing): boolean {
  const kind = listing.propertyType?.startsWith('APARTMENT') ? 'apartment' : 'house';
  return (item.transaction === 'all' || item.transaction === (listing.transaction ?? 'for-sale')) && (item.kind === 'all' || item.kind === kind);
}

export function visitChecklist<E extends ChecklistEntry>(listing: ChecklistListing, entries: E[], templates: ChecklistTemplate[]) {
  const fromTemplates = templates
    .filter((t) => appliesTo(t, listing))
    .map((t) => {
      const entry = entries.find((e) => e.templateId === t.id);
      return { label: t.label, done: entry?.done ?? false, templateId: t.id as string | undefined, entry };
    });
  const own = entries.filter((e) => !e.templateId).map((e) => ({ label: e.label, done: e.done, templateId: undefined, entry: e as E | undefined }));
  return [...fromTemplates, ...own];
}
