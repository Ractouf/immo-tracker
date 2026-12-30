import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { text } from '../common/api.helper.ts';
import { summarize } from '../listings/listings.helper.ts';
import { findListing, listListings, listRemoved } from '../listings/listings.service.ts';
import { listDuplicates, markDifferent, mergeListings, splitListing } from './duplicates.service.ts';

export function registerDuplicatesTools(server: McpServer): void {
  server.registerTool(
    'list_duplicates',
    {
      description: 'Pairs of homes that look like the same property listed twice, best match first, with why they match. Merge them with merge_listings, or mark them as different.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      const [pairs, all] = await Promise.all([listDuplicates(), Promise.all([listListings(), listRemoved()]).then((lists) => lists.flat())]);
      const home = (id: string) => summarize(all.find((l) => l.id === id)!);
      return text(pairs.map(({ aId, bId, score, reasons }) => ({ score, reasons, a: home(aId), b: home(bId) })));
    },
  );

  server.registerTool(
    'merge_listings',
    {
      description: "Merge two homes that are the same property, so they show as one. The merged home keeps the strongest status and visit of the two.",
      inputSchema: { keepId: z.string(), mergeId: z.string() },
    },
    async ({ keepId, mergeId }) => {
      const [keep, merge] = await Promise.all([findListing(keepId), findListing(mergeId)]);
      return text(summarize(await mergeListings(keep.id, merge.id)));
    },
  );

  server.registerTool(
    'split_listing',
    {
      description: 'Take one listing out of the home it was merged into, by the id of that listing (from otherListings in get_listing_details), so it shows on its own again.',
      inputSchema: { id: z.string() },
    },
    async ({ id }) => {
      await splitListing(id);
      return text(`${id} split from its home.`);
    },
  );

  server.registerTool(
    'mark_different',
    {
      description: 'Mark two homes as different properties, so they are no longer suggested as duplicates nor merged at sync.',
      inputSchema: { aId: z.string(), bId: z.string() },
    },
    async ({ aId, bId }) => {
      const [a, b] = await Promise.all([findListing(aId), findListing(bId)]);
      await markDifferent(a.id, b.id);
      return text(`${a.id} and ${b.id} marked as different.`);
    },
  );
}
