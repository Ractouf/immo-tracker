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

Two ways: with Node.js, or [with Docker](#with-docker) to host it on any machine.

### With Node.js

```bash
# Backend, port 3000
cd server && npm install && npm run dev

# Frontend, port 5500
cd app && npm install && npm run dev
```

Open http://localhost:5500.

### With Docker

Runs the whole app in one container. Needs only Docker with Compose, on x86-64 or ARM64 (a PC, a NAS, a Raspberry Pi…).

```bash
git clone https://github.com/Ractouf/immo-tracker.git
cd immo-tracker
docker compose up -d --build
```

Open http://localhost:5500, or `http://<machine>:5500` from another device on your network. The container starts again by itself after a reboot.

> [!WARNING]
> The app has no login: anyone who can reach it can read and change your data. Keep it on your home network or a VPN, or put a reverse proxy with a login in front of it. Never open its port to the internet.

#### Settings

All optional, in a `.env` file at the root of the project. Run `docker compose up -d` again after a change.

| Variable | Default | What it does |
|---|---|---|
| `HOST_PORT` | `5500` | Port the app opens on |
| `HOST_BIND` | `0.0.0.0` | Set to `127.0.0.1` to refuse other devices |
| `CARTO_API_KEY` | none | Key for the [map](#map) |
| `TZ` | `Europe/Brussels` | Time zone |

#### Where your data is

- **Listings, visits and settings** are in the `data` volume. They survive updates and restarts; only `docker compose down -v` deletes them.
- **Searches** are kept in each browser. On a new device, create your search again and sync: the ones still online come back with their sorting and visits.

#### Common tasks

Update to the latest version:

```bash
git pull
docker compose up -d --build
```

Back up the data to a `backup` folder, replacing the previous backup:

```bash
docker compose cp immo-tracker:/immo-tracker/server/data/. ./backup
```

Bring in data from an install without Docker, or from a backup (use `./backup` instead of `./server/data`). This replaces the files already in the volume:

```bash
docker compose down
docker compose run --rm --user root -v ./server/data:/import:ro immo-tracker sh -c "cp -r /import/. data/ && chown -R node:node data"
docker compose up -d
```

If something goes wrong, look at the logs:

```bash
docker compose logs -f
```

### Map

The **Carte** tab uses [CARTO](https://carto.com/) basemaps. Get a free API key on https://carto.com/basemaps/apikey/ and add it to a `.env` file at the root of the project:

```bash
CARTO_API_KEY=your-key
```

Restart the backend after changing it, or run `docker compose up -d` again with Docker.

Transport stops and lines come from STIB's open data (CC BY 4.0, Source: STIB - Open Data).

Built with Angular (frontend) and NestJS (backend), in TypeScript.
