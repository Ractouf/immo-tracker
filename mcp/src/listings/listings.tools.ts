import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { text } from '../common/api.helper.ts';
import { listChecklist } from '../checklist/checklist.service.ts';
import { LISTING_SORTS, sortBy } from '../../../server/src/common/shared/listing-sort.helper.ts';
import { LISTING_STATUSES, type Listing } from '../../../server/src/listings/listing.type.ts';
import { detail, listingIds, summarize } from './listings.helper.ts';
import { findListing, listListings, listRemoved, updateListing } from './listings.service.ts';

function sorted(listings: Listing[], sort: 'recent' | keyof typeof LISTING_SORTS, order?: 'asc' | 'desc'): Listing[] {
  if (sort === 'recent') return order === 'asc' ? [...listings].reverse() : listings;
  return sortBy(listings, LISTING_SORTS[sort].key, order ? (order === 'asc' ? 1 : -1) : LISTING_SORTS[sort].defaultDirection);
}

export function registerListingsTools(server: McpServer): void {
  server.registerTool(
    'list_listings',
    {
      description:
        'List tracked homes as compact summaries, most recently updated first unless sorted otherwise. Defaults to the ones still to sort. A home advertised several times appears once. ' +
        'rentPlusCharges is what is certain to be paid; trueCost adds an estimate of the bills not covered (trueCostEstimated).',
      inputSchema: {
        status: z.enum([...LISTING_STATUSES, 'removed']).default('pending').describe('pending = to sort, oui = yes, peutetre = maybe, non = no, removed = sold or offline'),
        query: z.string().optional().describe('Only homes whose title, address, agency or note contains this text'),
        sort: z.enum(['recent', ...Object.keys(LISTING_SORTS) as (keyof typeof LISTING_SORTS)[]]).default('recent').describe('recent = last update, priceDrop = share below its highest price, peb = energy rating'),
      order: z.enum(['asc', 'desc']).optional().describe('Defaults to the natural way: recent, surface and priceDrop high first, the others low first'),
      limit: z.number().int().min(1).max(200).default(30),
        offset: z.number().int().min(0).default(0),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ status, query, sort, order, limit, offset }) => {
      const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
      const all = status === 'removed' ? await listRemoved() : await listListings(status);
      const wanted = query ? all.filter((l) => plain([l.title, l.street, l.houseNumber, l.postalCode, l.locality, l.agencyName, l.ownerNote].filter(Boolean).join(' ')).includes(plain(query))) : all;
      return text({ total: wanted.length, offset, listings: sorted(wanted, sort, order).slice(offset, offset + limit).map(summarize) });
    },
  );

  server.registerTool(
    'get_listing_details',
    {
      description:
        "Read homes in full: the listing's text, price history, how the true cost is made up, its other listings and the visit. Use it whenever the summary isn't enough to decide. descriptionCut means the end of a long listing is missing.",
      inputSchema: { ids: z.array(z.string()).min(1).max(20).describe('Listing ids from list_listings, e.g. ["immoweb-22051316"]') },
      annotations: { readOnlyHint: true },
    },
    async ({ ids }) => {
      const [all, templates] = await Promise.all([Promise.all([listListings(), listRemoved()]).then((lists) => lists.flat()), listChecklist()]);
      return text(ids.map((id) => {
        const found = all.find((l) => listingIds(l).includes(id));
        return found ? detail(found, templates) : { id, error: 'No such listing' };
      }));
    },
  );

  server.registerTool(
    'set_listing_status',
    {
      description: 'Set the status of homes: pending = to sort, oui = yes, peutetre = maybe, non = no. Applies to every listing of the home.',
      inputSchema: {
        decisions: z.array(z.object({ id: z.string(), status: z.enum(LISTING_STATUSES) })).min(1).max(100),
      },
    },
    async ({ decisions }) => {
      const all = await listListings();
      const lines: string[] = [];
      for (const { id, status } of decisions) {
        const listing = all.find((l) => listingIds(l).includes(id));
        if (!listing) {
          lines.push(`${id}: not found among listings online, nothing saved`);
          continue;
        }
        try {
          await updateListing(listing.id, { status, reviewed: true });
          lines.push(`${id}: ${listing.status} -> ${status}`);
        } catch (error) {
          lines.push(`${id}: not saved, ${(error as Error).message}`);
        }
      }
      return text(lines.join('\n'));
    },
  );

  server.registerTool(
    'set_listing_note',
    {
      description: "Replace the owner's note on a home, shown on its card. Read the current note first to keep what should stay. An empty note removes it.",
      inputSchema: { id: z.string(), note: z.string().max(5000) },
    },
    async ({ id, note }) => {
      const listing = await findListing(id);
      const saved = await updateListing(listing.id, { ownerNote: note.trim() || null });
      return text({ id: listing.id, note: saved.ownerNote });
    },
  );
}
