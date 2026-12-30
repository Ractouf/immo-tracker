import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { text } from '../common/api.helper.ts';
import { listListings, listRemoved } from '../listings/listings.service.ts';
import { agencyStats } from './agencies.helper.ts';

export function registerAgenciesTools(server: McpServer): void {
  server.registerTool(
    'list_agencies',
    {
      description: 'Agencies behind the tracked homes (online and removed), with how many homes each has per status, sold and removed, their average price and the communes of the homes not rejected. Sorted by most Oui.',
      inputSchema: { query: z.string().optional().describe('Only agencies whose name contains this text') },
      annotations: { readOnlyHint: true },
    },
    async ({ query }) => {
      const stats = agencyStats([...(await listListings()), ...(await listRemoved())]);
      return text(query ? stats.filter((s) => s.agency.toLowerCase().includes(query.toLowerCase())) : stats);
    },
  );
}
