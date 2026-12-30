import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { text } from '../common/api.helper.ts';
import { listSearches } from './searches.service.ts';

export function registerSearchesTools(server: McpServer): void {
  server.registerTool(
    'list_searches',
    {
      description: "The owner's saved searches: sites, rent or buy, property type, postal codes, price range, minimum bedrooms. Only the active ones run on sync.",
      annotations: { readOnlyHint: true },
    },
    async () => text(await listSearches()),
  );
}
