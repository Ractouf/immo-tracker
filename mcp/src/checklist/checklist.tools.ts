import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { LISTING_TRANSACTIONS } from '../../../server/src/listings/listing.type.ts';
import { text } from '../common/api.helper.ts';
import { listChecklist, removeChecklistPoint, saveChecklistPoint } from './checklist.service.ts';

export function registerChecklistTools(server: McpServer): void {
  server.registerTool(
    'list_checklist',
    {
      description: 'The shared visit checklist: points added to every followed home they apply to. transaction: for-rent, for-sale or all; kind: house, apartment or all.',
      annotations: { readOnlyHint: true },
    },
    async () => text(await listChecklist()),
  );

  server.registerTool(
    'save_checklist_point',
    {
      description: 'Add a point to the shared visit checklist, or change one by its id (from list_checklist).',
      inputSchema: {
        id: z.string().optional(),
        label: z.string().min(1).optional(),
        transaction: z.enum(['all', ...LISTING_TRANSACTIONS]).optional(),
        kind: z.enum(['all', 'house', 'apartment']).optional(),
      },
    },
    async ({ id, ...change }) => {
      const current = id ? (await listChecklist()).find((p) => p.id === id) : undefined;
      if (id && !current) throw new Error(`No checklist point ${id}`);
      const point = { label: '', transaction: 'all' as const, kind: 'all' as const, ...current, ...Object.fromEntries(Object.entries(change).filter(([, v]) => v !== undefined)) };
      return text(await saveChecklistPoint({ ...point, id }));
    },
  );

  server.registerTool(
    'remove_checklist_point',
    {
      description: 'Remove a point from the shared visit checklist, by its id (from list_checklist).',
      inputSchema: { id: z.string() },
      annotations: { destructiveHint: true },
    },
    async ({ id }) => {
      await removeChecklistPoint(id);
      return text(`Point ${id} removed.`);
    },
  );
}
