# Immo Tracker

A personal tool to follow house listings on Belgian real estate sites: [Immoweb](https://www.immoweb.be/) and [Immovlan](https://immovlan.be/), to buy or to rent.

These sites show you the listings, but they don't remember which ones you've already seen, which you liked, or how their price changed. This app does.

## What it does

- Saves your searches and syncs their listings from every site with one click.
- Sort each listing into **Yes**, **Maybe** or **No**. New ones wait in a **To sort** tab.
- Tracks price changes, and spots listings that were sold or removed.
- Shows the same home posted on several sites, or by several agencies, as one listing.
- Shows the nearest metro, tram, bus and train stops, and the travel time to the places you go to often by public transport, bike and car.
- Plans your visits, with a checklist for each one.
- Stats per real estate agency.

Data is stored in JSON files in `server/data/`, with no database. The interface is in French.

## Run it

Two ways: with Node.js, or [with Docker](#with-docker).

### With Node.js

```bash
# Backend, port 3000
cd server && npm install && npm run dev

# Frontend, port 5500
cd app && npm install && npm run dev
```

Open http://localhost:5500.

Immoweb only answers real browsers, so each sync uses [Google Chrome](https://www.google.com/chrome/), which has to be installed. On a Mac it opens in the background. If a "Verify you are human" check appears, solve it within 2 minutes and the sync continues.

### With Docker

Immoweb can't sync in Docker, as the container has no Chrome. Immovlan can.

```bash
docker compose up -d --build
```

Open http://localhost:5500.

#### Settings

All optional, in a `.env` file at the root of the project. Run `docker compose up -d` again after a change.

| Variable | Default | What it does |
|---|---|---|
| `HOST_PORT` | `5500` | Port the app opens on |
| `HOST_BIND` | `0.0.0.0` | Set to `127.0.0.1` to refuse other devices |
| `CARTO_API_KEY` | none | Key for the [map](#map) |
| `TZ` | `Europe/Brussels` | Time zone |

### Map

The **Carte** tab uses [CARTO](https://carto.com/) basemaps. Get a free API key on https://carto.com/basemaps/apikey/ and add it to a `.env` file at the root of the project:

```bash
CARTO_API_KEY=your-key
```

Transport stops and lines come from the open data of STIB (CC BY 4.0, Source: STIB - Open Data) and SNCB, through [gtfs.be](https://gtfs.be/).

### MCP

Needs Node.js 22.18+.

```bash
cd mcp && npm install
claude mcp add immo-tracker -- node "$PWD/src/main.ts"
```

With Docker, add `-e IMMO_TRACKER_API=http://localhost:5500/api` before `--`.

Built with Angular (frontend) and NestJS (backend), in TypeScript.
