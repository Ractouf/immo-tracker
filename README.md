# Immo Tracker

A personal tool to follow house listings on Belgian real estate sites: [Immoweb](https://www.immoweb.be/) and [Immovlan](https://immovlan.be/), to buy or to rent.

These sites show you the listings, but they don't remember which ones you've already seen, which you liked, or how their price changed. This app does.

## What it does

- Saves your searches and syncs their listings from every site with one click.
- Sort each listing into **Yes**, **Maybe** or **No**. New ones wait in a **To sort** tab.
- Tracks price changes, and spots listings that were sold or removed.
- Shows the same home posted on several sites, or by several agencies, as one listing.
- Shows the nearest metro, tram and bus stops, and the travel time to the places you go to often by public transport, bike and car.
- Plans your visits, with a checklist for each one.
- Stats per real estate agency.

Data is stored in JSON files in `server/data/`, with no database. The interface is in French.

## Run it

Needs Node.js.

```bash
# Backend, port 3000
cd server && npm install && npm run dev

# Frontend, port 5500
cd app && npm install && npm run dev
```

Open http://localhost:5500.

### Map

The **Carte** tab uses [CARTO](https://carto.com/) basemaps. Get a free API key on https://carto.com/basemaps/apikey/ and add it to a `.env` file at the root of the project:

```bash
CARTO_API_KEY=your-key
```

Restart the backend after changing it.

### Claude (optional)

`mcp/` is an MCP server that lets Claude read your listings and sort the new ones with your own rules. Needs Node.js 22.18 or later, and the backend running.

```bash
cd mcp && npm install

# Back at the root of the project
cd .. && claude mcp add --scope user immo-tracker -- node "$(pwd)/mcp/src/index.ts"
```

Then ask Claude to sort your listings. It asks for your criteria the first time and keeps them in `triage-criteria.md`. Its decisions go to **Maybe** or **No** with a short reason in the note; **Yes** stays your choice.

To let Claude run a sync too, copy `mcp/search.example.json` to `mcp/search.json` and set your search: the app keeps its own searches in the browser, where Claude can't read them. Each sync from Claude first copies `listings.json` to `server/data/backups/` (the last 7 days are kept).

Transport stops and lines come from STIB's open data (CC BY 4.0, Source: STIB - Open Data).

Built with Angular (frontend) and NestJS (backend), in TypeScript.
