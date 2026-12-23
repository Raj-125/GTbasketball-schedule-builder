# NCAA Schedule Builder

We worked with GT men's basketball head coach, Scott Cross, and assistant manager, McIntyre Webb, to understand the needs for the team in the past 2025-2026 season. After some conversation, we came to a consensus that the most important software tools they needed would be offseason schedule building tools and player specific training optimization (data analysis). The following project is the first option: 

Offseason scheduling tool for a D1 men's basketball program. Pairs a React +
Vite frontend with an Express + SQLite backend that scrapes multiple
publicly-available sources and surfaces scheduling signals that matter
between April and July:

- **Previous-year BartTorvik** ratings (Barthag, adj O/D/T, WAB, SOS)
- **Two Q1 flags** — `Q1` (top 98 by last year's Barthag) and `Q1*`
  (continuity-adjusted: Barthag × returning-players factor × 0.9 if the
  coach changed), then re-ranked
- **Travel distance** (Haversine, miles from McCamish Pavilion) for every
  D1 arena
- **Returning production** and experience (derived from per-player roster
  class data)
- **Historical monthly splits** (Nov/Dec vs Feb/Mar adj efficiency margin)
- **Late-bloomer score** = 0.6·z(program_trend) + 0.4·z(continuity)
- **Confirmed coaching changes** (HoopDirt)
- **Multi-year home win %** (TeamRankings)

The home team is hard-coded to **Georgia Tech** in
[`server/config.js`](server/config.js).

## Quick start

```bash
npm install
npm run dev:all        # Vite on :5173, Express on :3001 (proxied as /api)
```

Open <http://localhost:5173>. On first load the app detects an empty
database and triggers a full refresh automatically. After that, click
**Refresh** in the header whenever you want to re-pull sources.

### Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server only |
| `npm run server` | Express API only |
| `npm run dev:all` | Both together via `concurrently` |
| `npm run build` | Production Vite build |
| `npm run lint` | ESLint |

## Data sources

| Source | Signal | Status |
| --- | --- | --- |
| `andreweatherman/toRvik-data` (GitHub CSV) | BartTorvik ratings, per-game factors, roster | stable |
| teamrankings.com | Multi-year home win % | scraped HTML |
| hoopdirt.com | Confirmed coaching changes | scraped HTML (heuristic) |
| evanmiya.com | Transfer portal counts | JS-rendered; currently informational only |

BartTorvik's own site is behind a JS challenge; we intentionally avoid it
and use the GitHub mirror instead. This constrains `PREV_SEASON` to the
most recent year available in that mirror (currently **2023**). Override
with `PREV_SEASON=2024 npm run server` once the mirror advances.

## Architecture

```
┌────────────────┐        ┌────────────────────────────┐
│  React / Vite  │  /api  │  Express + better-sqlite3  │
│  :5173         │───────▶│  :3001                     │
│                │        │  ┌──────────────────────┐  │
│  TeamTable     │        │  │ scrapers/*           │  │
│  FilterPanel   │        │  │  barttorvik          │  │
│  TeamCard      │        │  │  barttorvikReturning │  │
│  ScheduleBar   │        │  │  barttorvikHistory   │  │
│  RefreshButton │        │  │  hoopdirt            │  │
└────────────────┘        │  │  teamrankings        │  │
                          │  │  evanmiya            │  │
                          │  └──────────┬───────────┘  │
                          │             ▼              │
                          │   server/data/schedule.db  │
                          └────────────────────────────┘
```

## Database schema

See [`server/migrations.sql`](server/migrations.sql). The four tables are:

- `teams` — one row per D1 team with every scraped signal and computed score
- `monthly_splits` — `{team, season, month, adj_em, games}` history
- `schedule_games` — your in-progress non-conference schedule with H/A/N
- `meta` — per-source `last_refresh` timestamps plus `prev_season`

## Roadmap

- Per-player class breakdown (the TeamCard reserves space for it today)
- Proper Barttorvik returning-minutes %, once a non-challenged source is
  found or we ship a parquet reader for `player_season/*.parquet`
- DraftKings championship futures, once available in-season
- Structured EvanMiya transfer data, once its API stabilizes
