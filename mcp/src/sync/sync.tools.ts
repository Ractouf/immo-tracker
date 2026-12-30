import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { text } from '../common/api.helper.ts';
import { listListings } from '../listings/listings.service.ts';
import { sync } from './sync.service.ts';

export function registerSyncTools(server: McpServer): void {
  server.registerTool(
    'sync_listings',
    {
      description: 'Run the active searches on every site now: new listings, price changes, removed listings, duplicates. Takes 1 to 10 minutes. Returns the counts and how many listings are left to sort.',
      annotations: { openWorldHint: true },
    },
    async () => {
      const summary = await sync();
      const toSort = (await listListings('pending')).length;
      return text({ ...summary, toSort });
    },
  );
}
