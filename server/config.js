import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export const HOME_TEAM = {
  name: 'Georgia Tech',
  arena: 'McCamish Pavilion',
  city: 'Atlanta',
  state: 'GA',
  lat: 33.7765,
  lng: -84.3925,
};

export const PORT = Number(process.env.PORT) || 3001;

// Previous season: schedules for season N are built in spring/summer of season N-1.
// Barttorvik uses the ending year (2026 = 2025-26 season).
// Source: barttorvik.com/<year>_team_results.csv (the old toRvik-data GitHub
// mirror stopped updating after 2023).
export const PREV_SEASON = Number(process.env.PREV_SEASON) || 2026;

// Seasons to pull for historical monthly splits (late-bloomer analysis).
// Keep to years actually available in the source data.
export const HISTORY_SEASONS = (process.env.HISTORY_SEASONS
  ? process.env.HISTORY_SEASONS.split(',').map(Number)
  : [2021, 2022, 2023]);

export const DATA_DIR = resolve(__dirname, 'data');
export const DB_PATH = resolve(DATA_DIR, 'schedule.db');
export const ARENAS_PATH = resolve(DATA_DIR, 'arenas.json');
export const MIGRATIONS_PATH = resolve(__dirname, 'migrations.sql');
