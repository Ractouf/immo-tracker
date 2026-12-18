# Immo Tracker

A personal tool to follow house listings on Belgian real estate sites: [Immoweb](https://www.immoweb.be/) and [Immovlan](https://immovlan.be/).

These sites show you the listings, but they don't remember which ones you've already seen, which you liked, or how their price changed. This app does.

## What it does

- Saves your searches and syncs their listings from every site with one click.
- Sort each listing into **Yes**, **Maybe** or **No**. New ones wait in a **To sort** tab.
- Tracks price changes, and spots listings that were removed from their site.
- Recognises the same flat on two sites (same postal code, price, bedrooms, and address or position) and keeps it as one listing with a link to each site.
- Merges duplicate listings, for example when two agencies post the same house.
- Stats per real estate agency.
- Reads each ad's details at sync (charges, floor, heating, availability…) and finds the nearest metro, tram and bus stops with an estimated walking time.

Transit stops and lines come from STIB's open timetable data (CC BY 4.0, Source: STIB - Open Data), downloaded without a key from the [Mobility Database](https://mobilitydatabase.org/feeds/gtfs/mdb-1088) and cached in `server/data/transit-stops.json` for 60 days. Set `STIB_GTFS_URL` to use another copy of the feed. `POST /listings/enrich` fills details, transit and commutes for listings synced before these existed.

**Trajets** (header button): add the places you go to often. Each listing then shows its commute to them:
- Public transport, computed locally from that STIB feed: the median of departures at 8:00, 8:10 and 8:20 on a weekday, walking to and from stops and between nearby platforms. STIB only (no SNCB, De Lijn or TEC).
- Bike, from the keyless [routing.openstreetmap.de](https://routing.openstreetmap.de/) server, cached until a listing or destination moves.

Addresses are geocoded with [Nominatim](https://nominatim.openstreetmap.org/) and stored in `server/data/destinations.json` (not tracked).

Data is stored in a JSON file (`server/data/listings.json`), with no database. The interface is in French.

### Sites

Each site is one adapter in `server/src/sources/` (`SourceAdapter`: search, read an ad, check it's gone), registered in `listings.module.ts`. Every adapter maps its data onto the same `Listing` fields and the same value codes, so filters, labels and triage don't care where a listing came from. Listing ids are `<site>-<site's id>`, e.g. `immoweb-22051316`; files from before this were upgraded on first read.

- **Immoweb**: its JSON search API, and the `window.classified` object on each ad page.
- **Immovlan**: its search pages (20 results each, Brussels postal codes only) and the structured data and facts table on each ad page. It's read one request at a time over one kept-alive connection, because new connections to it sometimes hang.
- Not supported: Zimmo and Realo show a captcha to scripts.

### What the charges cover

Neither site has a field for it, so `server/src/listings/charges.ts` reads the ad's text: water, heating, electricity and internet are each included, paid on top, or not said. The ad's own sentences are kept (`chargesText`) to check it against. Run `npm test` in `server/` after changing it.

## Run it

Needs Node.js.

```bash
# Backend, port 3000
cd server && npm install && npm run dev

# Frontend, port 5500
cd app && npm install && npm run dev
```

Open http://localhost:5500.

The **Carte** tab uses [OpenStreetMap](https://www.openstreetmap.org/) tiles (no API key needed), with an Esri satellite layer.

### Triage with Claude

`mcp/` is an MCP server that lets Claude sort the **To sort** listings for you, using your rules in `triage-criteria.md` (repo root, not tracked). The backend must be running.

```bash
cd mcp && npm install
claude mcp add --scope user immo-tracker -- node /absolute/path/to/immo-tracker/mcp/src/index.ts
```

Then ask Claude to triage your listings, or run the `triage` prompt. Tools: `get_triage_criteria`, `save_triage_criteria`, `list_listings`, `get_listing_details` (the full ad, description included, read live from its site by the backend), `set_listing_status` (adds a `[Claude]` reason to the listing's note).

### Automatic sync and triage

`scripts/triage.mjs` lets a scheduled Claude task do this without the app open: `sync` (starts the backend if needed, keeps 7 daily backups in `server/data/backups/`, syncs), `pending`, `details <id…>`, `save <file>`, `stop`. `save` only accepts listings still to sort, and never "oui".

It syncs the search in `scripts/search.json` (not tracked: copy `scripts/search.example.json`). The app keeps its own searches in the browser, so change both when your search changes.

Built with Angular (frontend) and NestJS (backend), in TypeScript.
