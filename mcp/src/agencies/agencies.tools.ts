import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { text } from '../common/api.helper.ts';
import { listListings, listRemoved } from '../listings/listings.service.ts';
import { communeCounts, computeAgencyStats } from '../../../server/src/common/shared/agency-stats.helper.ts';

export function registerAgenciesTools(server: McpServer): void {
  server.registerTool(
    'list_agencies',
    {
      description: 'Agencies behind the tracked homes (online and removed), with how many homes each has per status, sold and removed, their average price and the communes of the homes not rejected. Sorted by most Oui.',
      inputSchema: { query: z.string().optional().describe('Only agencies whose name contains this text') },
      annotations: { readOnlyHint: true },
    },
    async ({ query }) => {
      const stats = computeAgencyStats([...(await listListings()), ...(await listRemoved())], 'Unknown agency', (l) => l.locality ?? l.postalCode ?? 'Unknown');
      const wanted = query ? stats.filter((s) => s.agencyName.toLowerCase().includes(query.toLowerCase())) : stats;
      return text(wanted.map(({ municipalities, ...s }) => ({ ...s, communes: communeCounts({ ...s, municipalities }) })));
    },
  );
}
