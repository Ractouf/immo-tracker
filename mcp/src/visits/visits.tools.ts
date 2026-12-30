import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ChecklistItem } from '../../../server/src/listings/listing.type.ts';
import { listChecklist } from '../checklist/checklist.service.ts';
import { text } from '../common/api.helper.ts';
import { findListing, listListings, listRemoved, updateListing } from '../listings/listings.service.ts';
import { openVisits, visitChecklist } from './visits.helper.ts';
import { VISIT_STAGES } from '../../../server/src/common/shared/visit-rules.helper.ts';
import { followed, saveVisit } from './visits.service.ts';

export function registerVisitsTools(server: McpServer): void {
  server.registerTool(
    'list_visits',
    {
      description: 'Homes the owner is following for a visit (to contact, contacted, application), soonest coming appointment first, with their appointments and checklist. "removed" means the listing is gone.',
      annotations: { readOnlyHint: true },
    },
    async () => text(openVisits([...(await listListings()), ...(await listRemoved())], await listChecklist())),
  );

  server.registerTool(
    'set_visit',
    {
      description:
        'Follow a home for a visit or stop following it, and set its stage: a_contacter = to contact, contacte = contacted, dossier = application sent, accepte = accepted, refuse = refused, abandon = dropped. Stopping removes its appointments and checklist.',
      inputSchema: { id: z.string(), follow: z.boolean().default(true), stage: z.enum(VISIT_STAGES).optional() },
    },
    async ({ id, follow, stage }) => {
      const listing = await findListing(id);
      const saved = await updateListing(listing.id, { visit: follow ? { ...(stage && { stage }) } : null });
      return text({ id: listing.id, visit: saved.visit ? { stage: saved.visit.stage } : null });
    },
  );

  server.registerTool(
    'save_appointment',
    {
      description: 'Add a visit appointment to a followed home, or change one by its appointmentId (from list_visits). at is local time, "YYYY-MM-DDTHH:mm" or just "YYYY-MM-DD".',
      inputSchema: { id: z.string(), appointmentId: z.string().optional(), at: z.string().nullable().optional(), notes: z.string().nullable().optional() },
    },
    async ({ id, appointmentId, at, notes }) => {
      const listing = await followed(id);
      const appointments = listing.visit!.appointments;
      const current = appointments.find((a) => a.id === appointmentId);
      if (appointmentId && !current) throw new Error(`No appointment ${appointmentId} on ${id}`);
      const next = { id: appointmentId ?? '', at: at === undefined ? (current?.at ?? null) : at, notes: notes === undefined ? (current?.notes ?? null) : notes };
      return text(await saveVisit(listing, { appointments: current ? appointments.map((a) => (a === current ? next : a)) : [...appointments, next] }));
    },
  );

  server.registerTool(
    'remove_appointment',
    {
      description: 'Remove a visit appointment from a followed home, by its appointmentId (from list_visits).',
      inputSchema: { id: z.string(), appointmentId: z.string() },
    },
    async ({ id, appointmentId }) => {
      const listing = await followed(id);
      return text(await saveVisit(listing, { appointments: listing.visit!.appointments.filter((a) => a.id !== appointmentId) }));
    },
  );

  server.registerTool(
    'set_checklist_item',
    {
      description: "Tick or untick a point of a followed home's visit checklist, by its label. A label that isn't in the checklist yet is added to this home only.",
      inputSchema: { id: z.string(), label: z.string().min(1), done: z.boolean() },
    },
    async ({ id, label, done }) => {
      const listing = await followed(id);
      const row = visitChecklist(listing, await listChecklist()).find((r) => r.label.toLowerCase() === label.trim().toLowerCase());
      const entries = listing.visit!.checklist;
      const checklist: ChecklistItem[] = row?.templateId
        ? [...entries.filter((e) => e.templateId !== row.templateId), { label: row.label, done, templateId: row.templateId }]
        : row
          ? entries.map((e) => (e.label === row.label && !e.templateId ? { ...e, done } : e))
          : [...entries, { label: label.trim(), done }];
      return text(await saveVisit(listing, { checklist }));
    },
  );

  server.registerTool(
    'remove_checklist_item',
    {
      description: "Remove a point added to one home's visit checklist, by its label. Points that come from the shared checklist can only be unticked.",
      inputSchema: { id: z.string(), label: z.string().min(1) },
    },
    async ({ id, label }) => {
      const listing = await followed(id);
      const checklist = listing.visit!.checklist.filter((e) => e.templateId || e.label.toLowerCase() !== label.trim().toLowerCase());
      if (checklist.length === listing.visit!.checklist.length) throw new Error(`No point "${label}" added to ${id}`);
      return text(await saveVisit(listing, { checklist }));
    },
  );
}
