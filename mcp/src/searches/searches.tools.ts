import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { LISTING_TRANSACTIONS } from '../../../server/src/listings/listing.type.ts';
import { SEARCH_PROPERTY_TYPES } from '../../../server/src/searches/search.type.ts';
import { text } from '../common/api.helper.ts';
import { listSearches, listSites, removeSearch, saveSearch } from './searches.service.ts';

export function registerSearchesTools(server: McpServer): void {
  server.registerTool(
    'list_searches',
    {
      description: "The owner's saved searches: sites, rent or buy, property type, postal codes, price range, minimum bedrooms. Only the active ones run on sync. Also lists the sites a search can cover.",
      annotations: { readOnlyHint: true },
    },
    async () => text({ searches: await listSearches(), sites: await listSites() }),
  );

  server.registerTool(
    'save_search',
    {
      description:
        'Add a search, or change one by its id (from list_searches): only the fields given change. Turn a search on or off with active. ' +
        'sites are ids from list_searches; leave them out to cover every site. A new search needs name, transaction, propertyType and postalCodes.',
      inputSchema: {
        id: z.string().optional(),
        name: z.string().min(1).optional(),
        active: z.boolean().optional(),
        sites: z.array(z.string()).min(1).optional(),
        transaction: z.enum(LISTING_TRANSACTIONS).optional(),
        propertyType: z.enum(SEARCH_PROPERTY_TYPES).optional(),
        postalCodes: z.array(z.string().regex(/^\d{4}$/)).min(1).optional(),
        minPrice: z.number().min(0).nullable().optional(),
        maxPrice: z.number().min(0).nullable().optional(),
        minBedroomCount: z.number().int().min(0).nullable().optional(),
      },
    },
    async ({ id, sites, ...change }) => {
      const current = id ? (await listSearches()).find((s) => s.id === id) : undefined;
      if (id && !current) throw new Error(`No search ${id}`);
      if (sites) {
        const known = new Set((await listSites()).map((s) => s.id));
        const unknown = sites.filter((s) => !known.has(s));
        if (unknown.length) throw new Error(`Unknown site ${unknown.join(', ')}: see list_searches`);
      }
      const changed = Object.fromEntries(Object.entries({ ...change, sources: sites }).filter(([, v]) => v !== undefined));
      const search = { active: true, minPrice: null, maxPrice: null, minBedroomCount: null, ...current, ...changed, id: current?.id ?? randomUUID() };
      if (!search.name || !search.transaction || !search.propertyType || !search.postalCodes) throw new Error('A new search needs name, transaction, propertyType and postalCodes');
      return text(await saveSearch(search));
    },
  );

  server.registerTool(
    'remove_search',
    {
      description: 'Delete a search by its id (from list_searches). Its listings stay.',
      inputSchema: { id: z.string() },
      annotations: { destructiveHint: true },
    },
    async ({ id }) => {
      if (!(await listSearches()).some((s) => s.id === id)) throw new Error(`No search ${id}`);
      await removeSearch(id);
      return text(`Search ${id} removed.`);
    },
  );
}
