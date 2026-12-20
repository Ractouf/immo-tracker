import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { api, listListings, listRemoved, type SyncSummary } from './api.ts';
import { openVisits, summarize } from './listings.ts';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const BACKUPS = join(ROOT, 'server', 'data', 'backups');
const SEARCH_FILE = join(ROOT, 'mcp', 'search.json');
const KEPT_BACKUPS = 7;

function backUp(): void {
  const file = join(ROOT, 'server', 'data', 'listings.json');
  if (!existsSync(file)) return;
  mkdirSync(BACKUPS, { recursive: true });
  copyFileSync(file, join(BACKUPS, `listings-${new Date().toISOString().slice(0, 10)}.json`));
  const old = readdirSync(BACKUPS).filter((f) => /^listings-\d{4}-\d\d-\d\d\.json$/.test(f)).sort().slice(0, -KEPT_BACKUPS);
  for (const f of old) rmSync(join(BACKUPS, f));
}

export async function sync() {
  if (!existsSync(SEARCH_FILE)) throw new Error('No mcp/search.json: copy mcp/search.example.json to it and set the search.');
  const search: unknown = JSON.parse(readFileSync(SEARCH_FILE, 'utf8'));
  const online = await listListings();
  backUp();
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
