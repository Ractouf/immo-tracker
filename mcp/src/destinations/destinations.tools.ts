import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { text } from '../common/api.helper.ts';
import { COMMUTE_MODES } from '../../../server/src/destinations/destination.type.ts';
import { listDestinations, removeDestination, saveDestination, searchAddress } from './destinations.service.ts';

export function registerDestinationsTools(server: McpServer): void {
  server.registerTool(
    'list_destinations',
    {
      description: "The places the owner travels to (Trajets): travel times from every home are computed to each, by transit, bike and car. preferred are the owner's usual ways to get there.",
      annotations: { readOnlyHint: true },
    },
    async () => text(await listDestinations()),
  );

  server.registerTool(
    'search_address',
    {
      description: 'Find Belgian addresses matching a text, to use with save_destination.',
      inputSchema: { query: z.string().min(3) },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ query }) => text(await searchAddress(query)),
  );

  server.registerTool(
    'save_destination',
    {
      description: 'Add a place to travel to (Trajets), or change one by its id (from list_destinations). address is looked up like search_address and the best match is used. Travel times are computed at the next sync.',
      inputSchema: {
        id: z.string().optional(),
        label: z.string().min(1).optional(),
        address: z.string().min(3).optional(),
        preferred: z.array(z.enum(COMMUTE_MODES)).optional(),
      },
    },
    async ({ id, label, address, preferred }) => {
      const current = id ? (await listDestinations()).find((d) => d.id === id) : undefined;
      if (id && !current) throw new Error(`No destination ${id}`);
      const matches = address ? await searchAddress(address) : [];
      const place = address ? (matches.find((m) => m.address.toLowerCase() === address.toLowerCase()) ?? matches[0]) : current;
      if (!place) throw new Error(address ? `No address found for "${address}"` : 'address is required for a new destination');
      const name = label ?? current?.label;
      if (!name) throw new Error('label is required for a new destination');
      return text(await saveDestination({ id, label: name, address: place.address, lat: place.lat, lon: place.lon, preferred: preferred ?? current?.preferred ?? [] }));
    },
  );

  server.registerTool(
    'remove_destination',
    {
      description: 'Remove a place to travel to (Trajets), by its id (from list_destinations), with its travel times.',
      inputSchema: { id: z.string() },
      annotations: { destructiveHint: true },
    },
    async ({ id }) => {
      await removeDestination(id);
      return text(`Destination ${id} removed.`);
    },
  );
}
