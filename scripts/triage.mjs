// Command-line access to the backend for the scheduled sync and triage (see README, "Tri automatique").
//   node scripts/triage.mjs sync           start the backend if needed, back up, sync, print a summary
//   node scripts/triage.mjs pending        compact list of the listings to sort
//   node scripts/triage.mjs details <id…>  full ads
//   node scripts/triage.mjs save <file>    save [{ id, status, ownerNote }]: pending listings only, never "oui"
//   node scripts/triage.mjs stop           stop the backend, only if `sync` started it
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = join(ROOT, 'server');
const DATA = join(SERVER, 'data');
const BACKUPS = join(DATA, 'backups');
const PID_FILE = join(BACKUPS, 'backend.pid');
const KEPT_BACKUPS = 7;

// node:http rather than fetch, which gives up after 5 minutes: a big sync can take longer.
function api(method, path, body) {
  return new Promise((resolve, reject) => {
    const req = request({ host: 'localhost', port: 3000, method, path: `/listings${path}`, headers: { 'Content-Type': 'application/json' } }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => (text += chunk));
      res.on('end', () => (res.statusCode < 400 ? resolve(text ? JSON.parse(text) : null) : reject(new Error(`${method} ${path}: ${res.statusCode} ${text.slice(0, 300)}`))));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

const pending = () => api('GET', '?status=pending');
const isUp = () => pending().then(Array.isArray, () => false);

async function ensureBackend() {
  if (await isUp()) return;
  const log = openSync(join(BACKUPS, 'backend.log'), 'w');
  const child = spawn(process.execPath, ['dist/main.js'], { cwd: SERVER, detached: true, windowsHide: true, stdio: ['ignore', log, log] });
  child.unref();
  writeFileSync(PID_FILE, String(child.pid));
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    if (await isUp()) return;
  }
  throw new Error('The backend did not start: see server/data/backups/backend.log (run "npm run build" in server/ if dist/ is missing)');
}

function backUp() {
  const file = join(DATA, 'listings.json');
  if (!existsSync(file)) return;
  copyFileSync(file, join(BACKUPS, `listings-${new Date().toISOString().slice(0, 10)}.json`));
  const old = readdirSync(BACKUPS).filter((f) => /^listings-\d{4}-\d\d-\d\d\.json$/.test(f)).sort().slice(0, -KEPT_BACKUPS);
  for (const f of old) rmSync(join(BACKUPS, f));
}

const compact = (l) => ({
  id: l.id, title: l.title, subtype: l.subtype, price: l.price, charges: l.monthlyCharges, total: l.totalMonthlyCost,
  // true = in the charges, false = paid on top, null = the ad doesn't say.
  chargesInclude: { water: l.waterIncluded, heating: l.heatingIncluded, electricity: l.electricityIncluded, internet: l.internetIncluded }, chargesText: l.chargesText,
  // Rent + charges as the true cost counts them (charges read from the text when the site's field is empty; cheapest merged
  // ad); just the rent when the charges are unknown.
  rentPlusCharges: l.trueCost ? l.trueCost.parts.filter((p) => !p.estimated && /^(Loyer|Charges)/.test(p.label)).reduce((sum, p) => sum + p.amount, 0) : undefined,
  trueCost: l.trueCost?.total, trueCostEstimated: l.trueCost?.estimated, visit: l.visit ? { stage: l.visit.stage, at: l.visit.at } : undefined,
  // Other rents asked for the same flat by its other ads online (merged duplicates).
  otherPrices: [...new Set((l.groupHistory ?? []).filter((h) => !h.removedAt && h.price != null && h.price !== l.price).map((h) => h.price))].join(', ') || undefined,
  address: [l.street, l.houseNumber, l.postalCode, l.locality].filter(Boolean).join(' '), bedrooms: l.bedroomCount, m2: l.netHabitableSurface,
  peb: l.peb, furnished: l.isFurnished, floor: l.floor, heating: l.heatingType, available: l.availableImmediately ? 'now' : l.availabilityDate,
  flag: l.flagMain, agency: l.agencyName, url: l.url,
});

/** Flats with a visit in play, the soonest dated visit first; gone ones flagged. */
async function openVisits() {
  const live = [...(await api('GET', '')), ...(await api('GET', '?removed=true'))].filter((l) => l.visit && !['accepte', 'refuse', 'abandon'].includes(l.visit.stage));
  return live
    .sort((a, b) => (a.visit.at ?? '\uffff').localeCompare(b.visit.at ?? '\uffff'))
    .map((l) => ({ ...compact(l), removedAt: l.removedAt ?? undefined, checklistOpen: l.visit.checklist.filter((i) => !i.done).length }));
}

const commands = {
  async sync() {
    mkdirSync(BACKUPS, { recursive: true });
    await ensureBackend();
    backUp();
    const searchFile = join(ROOT, 'scripts', 'search.json');
    if (!existsSync(searchFile)) throw new Error('No scripts/search.json: copy scripts/search.example.json and set your search.');
    const search = JSON.parse(readFileSync(searchFile, 'utf8'));
    const summary = await api('POST', '/sync', { searches: [search] });
    const ouiRemoved = (await api('GET', '?removed=true')).filter((l) => l.status === 'oui').map((l) => ({ ...compact(l), removedAt: l.removedAt }));
    const oui = (await api('GET', '?status=oui')).map(compact);
    console.log(JSON.stringify({ summary, toSort: (await pending()).length, oui, ouiRemoved, visits: await openVisits() }, null, 1));
  },
  async visits() {
    console.log(JSON.stringify(await openVisits(), null, 1));
  },
  async pending() {
    for (const l of await pending()) console.log(JSON.stringify(compact(l)));
  },
  async details(...ids) {
    for (const id of ids) {
      const { ad } = await api('GET', `/${encodeURIComponent(id)}/details`).catch((error) => ({ ad: { error: error.message } }));
      console.log(`## ${id}\n${JSON.stringify(ad)}`);
    }
  },
  async save(file) {
    const updates = JSON.parse(readFileSync(file, 'utf8'));
    const open = new Set((await pending()).map((l) => l.id));
    const refused = updates.filter((u) => !open.has(u.id) || !['peutetre', 'non'].includes(u.status) || !u.ownerNote?.startsWith('[Claude] '));
    if (refused.length) throw new Error(`Nothing saved. Only pending listings, "peutetre" or "non", with a note starting "[Claude] ". Refused: ${refused.map((u) => u.id).join(', ')}`);
    const results = await api('PATCH', '', { updates: updates.map(({ id, status, ownerNote }) => ({ id, status, ownerNote })) });
    console.log(JSON.stringify({ saved: results.filter((r) => !r.error).length, errors: results.filter((r) => r.error), stillToSort: (await pending()).length }));
  },
  async stop() {
    if (!existsSync(PID_FILE)) return console.log('The backend was not started by this script: left running.');
    try {
      process.kill(Number(readFileSync(PID_FILE, 'utf8')));
    } catch {
      // Already stopped.
    }
    rmSync(PID_FILE);
    console.log('Backend stopped.');
  },
};

const [command, ...args] = process.argv.slice(2);
if (!commands[command]) throw new Error(`Commands: ${Object.keys(commands).join(', ')}`);
await commands[command](...args);
