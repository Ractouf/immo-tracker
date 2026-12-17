import { readFile, writeFile } from 'node:fs/promises';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { type Listing, listingDetails, listListings, STATUSES, updateListings } from './tracker.ts';

// The owner's triage rules live in a markdown file next to the repo root, outside git.
const CRITERIA_FILE = new URL('../../triage-criteria.md', import.meta.url);
// Claude's reason is one `[Claude] …` line in the listing's note, below the owner's own text.
const CLAUDE_LINE = /^\[Claude\] .*$\n?/gm;

const server = new McpServer({ name: 'immo-tracker', version: '0.0.1' });

function text(value: unknown) {
  return { content: [{ type: 'text' as const, text: typeof value === 'string' ? value : JSON.stringify(value, null, 1) }] };
}

function summarize(l: Listing) {
  const firstPrice = l.priceHistory[0]?.price;
  return {
    id: l.id,
    site: l.source,
    title: l.title,
    price: l.price,
    firstPrice: firstPrice !== l.price ? firstPrice : undefined,
    type: [l.propertyType, l.subtype].filter(Boolean).join('/'),
    where: [l.street, l.houseNumber, l.postalCode, l.locality].filter(Boolean).join(' '),
    bedrooms: l.bedroomCount,
    surface: l.netHabitableSurface,
    land: l.landSurface,
    peb: l.peb,
    // From the full ad, read at sync; undefined (left out) when the ad doesn't say.
    transaction: l.transaction,
    charges: l.monthlyCharges ?? undefined,
    totalPerMonth: l.totalMonthlyCost ?? undefined,
    // Read from the ad's text: true = in the charges, false = paid on top, left out = not said.
    chargesInclude: { water: l.waterIncluded ?? undefined, heating: l.heatingIncluded ?? undefined, electricity: l.electricityIncluded ?? undefined, internet: l.internetIncluded ?? undefined },
    chargesText: l.chargesText ?? undefined,
    // Rent + charges + estimated bills the charges don't cover (settings in the app's "Coûts").
    trueCostPerMonth: l.trueCost ? `${l.trueCost.total} € (${l.trueCost.parts.map((p) => `${p.label} ${p.amount}${p.estimated ? '~' : ''}`).join(', ')})` : undefined,
    visit: l.visit ? { stage: l.visit.stage, at: l.visit.at ?? undefined, notes: l.visit.notes ?? undefined } : undefined,
    furnished: l.isFurnished ?? undefined,
    pets: l.petsAllowed ?? undefined,
    floor: l.floor ?? undefined,
    lift: l.hasLift ?? undefined,
    heating: l.heatingType ?? undefined,
    energyKwhPerM2: l.energyConsumption ?? undefined,
    kitchen: l.kitchenType ?? undefined,
    terrace: l.hasTerrace ? (l.terraceSurface ?? true) : undefined,
    garden: l.hasGarden ? (l.gardenSurface ?? true) : undefined,
    cellar: l.hasCellar ?? undefined,
    available: l.availableImmediately ? 'now' : (l.availabilityDate ?? undefined),
    // Nearest STIB stop per mode: "Montgomery 5min [1]" (walk estimate from straight-line distance).
    transit: l.transit
      ? Object.fromEntries(
          (['metro', 'tram', 'bus'] as const).flatMap((mode) => {
            const stop = l.transit?.[mode];
            return stop ? [[mode, `${stop.name} ${stop.walkMinutes}min [${stop.lines.map((line) => line.ref).join(',')}]`]] : [];
          }),
        )
      : undefined,
    // Per destination the user set in the app: "Bureau: 24min transit [80>1], 18min bike" (transit leaves ~8:00 on a weekday).
    commute: l.commute?.map(
      (c) =>
        `${c.label}: ${c.transitMinutes === null ? '>2h' : `${c.transitMinutes}min`} transit${c.transitLines.length ? ` [${c.transitLines.join('>')}]` : ''}` +
        (c.bikeMinutes === null ? '' : `, ${c.bikeMinutes}min bike`),
    ),
    flag: l.flagMain,
    agency: l.agencyName,
    firstSeen: l.firstSeenAt.slice(0, 10),
    status: l.status,
    note: l.ownerNote || undefined,
    url: l.url,
  };
}

server.registerTool(
  'get_triage_criteria',
  {
    description: "Read the owner's triage criteria (what makes a listing Oui, Peut-être or Non). Read this before deciding on any listing.",
    annotations: { readOnlyHint: true },
  },
  async () => {
    try {
      return text(await readFile(CRITERIA_FILE, 'utf-8'));
    } catch {
      return text('No criteria saved yet. Ask the owner what they are looking for, then save it with save_triage_criteria.');
    }
  },
);

server.registerTool(
  'save_triage_criteria',
  {
    description: "Replace the owner's triage criteria with new markdown. Only save what the owner said; keep their existing rules unless they changed them.",
    inputSchema: { markdown: z.string().min(1).describe('The full criteria document, in markdown') },
  },
  async ({ markdown }) => {
    await writeFile(CRITERIA_FILE, markdown, 'utf-8');
    return text('Criteria saved.');
  },
);

server.registerTool(
  'list_listings',
  {
    description:
      'List tracked listings (from Immoweb and Immovlan), newest change first, as compact summaries. Defaults to the "pending" ones (the "À trier" tab) that still need a decision. The same property on several sites, or merged in the app, appears once.',
    inputSchema: {
      status: z.enum(STATUSES).default('pending').describe('pending = to sort, oui = yes, peutetre = maybe, non = no'),
      limit: z.number().int().min(1).max(200).default(50),
      offset: z.number().int().min(0).default(0),
    },
    annotations: { readOnlyHint: true },
  },
  async ({ status, limit, offset }) => {
    const listings = await listListings(status);
    return text({ total: listings.length, offset, listings: listings.slice(offset, offset + limit).map(summarize) });
  },
);

server.registerTool(
  'get_listing_details',
  {
    description:
      "Read one listing's full ad from its site (Immoweb or Immovlan): description, rooms, floor, condition, energy, charges, furnished, pets, terrace/garden, parking, availability. Use it whenever the summary isn't enough to decide.",
    inputSchema: { id: z.string().describe('The listing id from list_listings, e.g. "immoweb-22051316"') },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async ({ id }) => {
    const { listing, ad } = await listingDetails(id);
    return text({ tracked: summarize(listing), ad });
  },
);

server.registerTool(
  'set_listing_status',
  {
    description:
      'Sort listings into Oui / Peut-être / Non (or back to pending). Each decision can carry a one-line reason, which is added to the listing\'s note in the app, after any note the owner wrote. The change applies to every merged duplicate of the listing.',
    inputSchema: {
      decisions: z
        .array(
          z.object({
            id: z.string(),
            status: z.enum(STATUSES),
            reason: z.string().max(300).optional().describe('Short reason in French, shown in the app'),
          }),
        )
        .min(1)
        .max(100),
    },
  },
  async ({ decisions }) => {
    const notes = new Map((await listListings()).map((l) => [l.id, l.ownerNote ?? '']));
    const updates = decisions.map(({ id, status, reason }) => {
      const ownNote = notes.get(id)?.replace(CLAUDE_LINE, '').trim();
      return { id, status, ownerNote: reason ? [ownNote, `[Claude] ${reason}`].filter(Boolean).join('\n') : undefined };
    });
    const results = await updateListings(updates);
    return text(results.map((r, i) => `${r.id}: ${r.error ?? updates[i].status}`).join('\n'));
  },
);

server.registerPrompt(
  'triage',
  { description: 'Sort the listings waiting in "À trier" using the saved criteria' },
  () => ({
    messages: [
      {
        role: 'user',
        content: {
          type: 'text',
          text:
            'Trie mes annonces immo-tracker en attente. Lis d\'abord mes critères (get_triage_criteria) ; s\'il n\'y en a pas, demande-les-moi et enregistre-les. ' +
            'Puis parcours list_listings (pending), ouvre get_listing_details dès que le résumé ne suffit pas, et classe chaque annonce avec set_listing_status ' +
            '(oui / peutetre / non) avec une raison courte. Dans le doute, mets peutetre plutôt que non. Termine par un récapitulatif des Oui.',
        },
      },
    ],
  }),
);

await server.connect(new StdioServerTransport());
