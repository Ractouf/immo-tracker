import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { api, listListings, listRemoved, type SyncSummary } from './api.ts';
import { openVisits, summarize } from './listings.ts';

const SEARCH_FILE = fileURLToPath(new URL('../search.json', import.meta.url));

export async function sync() {
  if (!existsSync(SEARCH_FILE)) throw new Error('No mcp/search.json: copy mcp/search.example.json to it and set the search.');
  const search: unknown = JSON.parse(readFileSync(SEARCH_FILE, 'utf8'));
  const online = await listListings();
  const summary = await api<SyncSummary>('POST', '/listings/sync', { searches: [search] });
  const [after, removed] = await Promise.all([listListings(), listRemoved()]);
  const wasOnline = new Set(online.map((l) => l.id));
  return {
    summary,
    toSort: after.filter((l) => l.status === 'pending').length,
    oui: after.filter((l) => l.status === 'oui').map(summarize),
    ouiJustRemoved: removed.filter((l) => l.status === 'oui' && wasOnline.has(l.id)).map(summarize),
    visits: openVisits([...after, ...removed]),
  };
}
