import type { ChecklistItem, Listing, Visit, VisitPatch, VisitStage } from './listing.model';

/** In order: the stages a flat goes through, then the two ways it ends badly. */
export const VISIT_STAGES: VisitStage[] = ['a_contacter', 'contacte', 'visite_prevue', 'visite', 'dossier', 'accepte', 'refuse', 'abandon'];
/** Still in play: "to visit" for filters and the old star. */
export const OPEN_STAGES = new Set<VisitStage>(['a_contacter', 'contacte', 'visite_prevue', 'visite', 'dossier']);

/** What to check at every visit, keyed so a point Claude raised in the note doesn't appear twice. */
const STANDARD: { key: string; label: string; match: RegExp }[] = [
  { key: 'entry', label: 'Date d’entrée et durée du bail', match: /\bdate\b|disponib|libre|\bbail\b/ },
  { key: 'deposit', label: 'Garantie locative : montant et forme (compte bloqué, banque)', match: /garantie/ },
  { key: 'domicile', label: 'Domiciliation possible', match: /domicili/ },
  { key: 'laundry', label: 'Emplacement et raccordement machine à laver', match: /machine|lave-linge|buanderie/ },
  { key: 'damp', label: 'Humidité, moisissures, odeurs (coins, salle de bain)', match: /humid|moisi/ },
  { key: 'water', label: 'Pression et eau chaude (ouvrir un robinet)', match: /pression/ },
  { key: 'noise', label: 'Bruit : rue, voisins, châssis', match: /bruit|rez|cote rue|côté rue/ },
  { key: 'heating', label: 'Chauffage : type, âge de la chaudière, thermostat', match: /chauff|mazout|gaz/ },
  { key: 'network', label: 'Réseau mobile et internet', match: /internet|reseau|réseau/ },
  { key: 'charges', label: 'Charges : ce qu’elles couvrent, dernier décompte annuel', match: /charges?/ },
  { key: 'peb', label: 'Certificat PEB : classe et consommation', match: /\bpeb\b/ },
  { key: 'surface', label: 'Surface réelle et plan', match: /surface|m²|chambre|mezzanine|studio/ },
];

/** The checklist a new visit starts with: the standard points, then the open questions from the listing's note. */
export function startChecklist(listing: Pick<Listing, 'ownerNote'>): ChecklistItem[] {
  const items = STANDARD.map(({ label }) => ({ label, done: false }));
  for (const point of notePoints(listing.ownerNote)) {
    const standard = STANDARD.find((s) => s.match.test(point.toLowerCase()));
    // A point that only names a standard topic adds nothing; one with details is kept next to it.
    if (standard && point.split(/\s+/).length <= 3) continue;
    const label = `À vérifier : ${point}`;
    if (!items.some((i) => i.label === label)) items.push({ label, done: false });
  }
  return items;
}

/** The items after "À vérifier :" and "Flou :" in a note, split on commas and "et" outside parentheses. */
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

/**
 * The visit after a change: null clears it; a first change starts it ("à contacter" unless a stage is given) with
 * its checklist. Every stage change is dated in its history.
 */
export function applyVisitPatch(current: Visit | null | undefined, patch: VisitPatch | null, listing: Pick<Listing, 'ownerNote'>, now: string): Visit | null {
  if (patch === null) return null;
  const base: Visit = current ?? { stage: 'a_contacter', at: null, checklist: startChecklist(listing), notes: null, history: [{ stage: 'a_contacter', date: now }] };
  const stage = patch.stage && VISIT_STAGES.includes(patch.stage) ? patch.stage : base.stage;
  return {
    stage,
    at: patch.at !== undefined ? validDate(patch.at) : base.at,
    checklist: patch.checklist !== undefined ? cleanChecklist(patch.checklist) : base.checklist,
    notes: patch.notes !== undefined ? patch.notes?.trim() || null : base.notes,
    history: stage !== base.stage ? [...base.history, { stage, date: now }] : base.history,
  };
}

/** "2026-12-21T18:30" (local time, as a date-time input gives it), or null. */
function validDate(value: string | null): string | null {
  return value && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(value) ? value : null;
}

function cleanChecklist(items: unknown): ChecklistItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((i): i is ChecklistItem => typeof i?.label === 'string' && i.label.trim() !== '')
    .map((i) => ({ label: i.label.trim(), done: i.done === true, ...(typeof i.note === 'string' && i.note.trim() ? { note: i.note.trim() } : {}) }));
}
