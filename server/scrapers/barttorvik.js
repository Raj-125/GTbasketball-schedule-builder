import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import { getDb, setMeta } from '../db.js';
import { haversineMiles } from '../utils/distance.js';
import {
  HOME_TEAM,
  PREV_SEASON,
  ARENAS_PATH,
} from '../config.js';

const BT_CSV = (year) => `https://barttorvik.com/${year}_team_results.csv`;

// Column indices into barttorvik.com/<year>_team_results.csv.
// Header has two columns named "rank" (overall at 0, barthag rank at 9),
// so we parse positionally instead of by name.
const COL = {
  team: 1,
  conf: 2,
  adj_o: 4,
  adj_o_rk: 5,
  adj_d: 6,
  adj_d_rk: 7,
  barthag: 8,
  barthag_rk: 9,
  ov_cur_sos: 15,
  nc_cur_sos: 16,
  ov_fut_sos: 18,
  nc_fut_sos: 19,
  ov_elite_sos: 21,
  nc_elite_sos: 22,
  wab: 41,
  adj_t: 44,
};

function toNum(v) {
  if (v == null) return null;
  const s = String(v).trim();
  if (s === '' || s === 'NA') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export async function scrape() {
  const db = getDb();

  const url = BT_CSV(PREV_SEASON);
  const res = await fetch(url, {
    headers: { 'User-Agent': 'ncaab-schedule-builder/1.0' },
  });
  if (!res.ok) {
    return { updated: 0, error: `BartTorvik CSV ${res.status} @ ${url}` };
  }
  const csv = await res.text();

  const records = parse(csv, {
    columns: false,
    skip_empty_lines: true,
    relax_column_count: true,
    from_line: 2,
  });

  const arenas = JSON.parse(readFileSync(ARENAS_PATH, 'utf-8'));
  const arenaMap = new Map(arenas.map((a) => [a.team, a]));

  const rows = [];
  for (const rec of records) {
    const name = (rec[COL.team] || '').trim();
    if (!name) continue;

    const row = { name, conf: (rec[COL.conf] || '').trim() };
    row.barthag = toNum(rec[COL.barthag]);
    row.barthag_rk = toNum(rec[COL.barthag_rk]);
    row.adj_o = toNum(rec[COL.adj_o]);
    row.adj_o_rk = toNum(rec[COL.adj_o_rk]);
    row.adj_d = toNum(rec[COL.adj_d]);
    row.adj_d_rk = toNum(rec[COL.adj_d_rk]);
    row.adj_t = toNum(rec[COL.adj_t]);
    row.adj_t_rk = null;
    row.wab = toNum(rec[COL.wab]);
    row.nc_elite_sos = toNum(rec[COL.nc_elite_sos]);
    row.nc_cur_sos = toNum(rec[COL.nc_cur_sos]);
    row.nc_fut_sos = toNum(rec[COL.nc_fut_sos]);
    row.ov_elite_sos = toNum(rec[COL.ov_elite_sos]);
    row.ov_cur_sos = toNum(rec[COL.ov_cur_sos]);
    row.ov_fut_sos = toNum(rec[COL.ov_fut_sos]);

    rows.push(row);
  }

  // Derive adj_t_rk: team_results.csv does not include it, so rank by adj_t desc.
  const tempoRanked = rows
    .filter((r) => r.adj_t != null)
    .slice()
    .sort((a, b) => b.adj_t - a.adj_t);
  tempoRanked.forEach((r, i) => {
    r.adj_t_rk = i + 1;
  });

  const upsert = db.prepare(`
    INSERT INTO teams (
      name, conf, barthag, barthag_rk, adj_o, adj_o_rk, adj_d, adj_d_rk,
      adj_t, adj_t_rk, wab, nc_elite_sos, nc_cur_sos, nc_fut_sos,
      ov_elite_sos, ov_cur_sos, ov_fut_sos,
      arena, city, state, lat, lng, travel_miles,
      q1_flag_prev, updated_at
    )
    VALUES (
      @name, @conf, @barthag, @barthag_rk, @adj_o, @adj_o_rk, @adj_d, @adj_d_rk,
      @adj_t, @adj_t_rk, @wab, @nc_elite_sos, @nc_cur_sos, @nc_fut_sos,
      @ov_elite_sos, @ov_cur_sos, @ov_fut_sos,
      @arena, @city, @state, @lat, @lng, @travel_miles,
      @q1_flag_prev, CURRENT_TIMESTAMP
    )
    ON CONFLICT(name) DO UPDATE SET
      conf = excluded.conf,
      barthag = excluded.barthag,
      barthag_rk = excluded.barthag_rk,
      adj_o = excluded.adj_o, adj_o_rk = excluded.adj_o_rk,
      adj_d = excluded.adj_d, adj_d_rk = excluded.adj_d_rk,
      adj_t = excluded.adj_t, adj_t_rk = excluded.adj_t_rk,
      wab = excluded.wab,
      nc_elite_sos = excluded.nc_elite_sos,
      nc_cur_sos = excluded.nc_cur_sos,
      nc_fut_sos = excluded.nc_fut_sos,
      ov_elite_sos = excluded.ov_elite_sos,
      ov_cur_sos = excluded.ov_cur_sos,
      ov_fut_sos = excluded.ov_fut_sos,
      arena = excluded.arena,
      city = excluded.city,
      state = excluded.state,
      lat = excluded.lat,
      lng = excluded.lng,
      travel_miles = excluded.travel_miles,
      q1_flag_prev = excluded.q1_flag_prev,
      updated_at = CURRENT_TIMESTAMP
  `);

  let count = 0;
  db.transaction(() => {
    for (const row of rows) {
      const rk = row.barthag_rk;
      row.q1_flag_prev = rk != null && rk <= 98 ? 1 : 0;

      const arena = arenaMap.get(row.name);
      row.arena = arena?.arena ?? null;
      row.city = arena?.city ?? null;
      row.state = arena?.state ?? null;
      row.lat = arena?.lat ?? null;
      row.lng = arena?.lng ?? null;
      row.travel_miles = haversineMiles(
        HOME_TEAM.lat,
        HOME_TEAM.lng,
        row.lat,
        row.lng
      );

      upsert.run(row);
      count++;
    }
  })();

  // Prune teams no longer in the current Barttorvik scrape (programs that
  // dropped out of D1 or were rebranded). `schedule_games` cascades via FK;
  // `monthly_splits` keeps its rows under the old names but stays orphaned.
  const scrapedNames = new Set(rows.map((r) => r.name));
  const stale = db
    .prepare('SELECT name FROM teams')
    .all()
    .map((r) => r.name)
    .filter((n) => !scrapedNames.has(n));
  const del = db.prepare('DELETE FROM teams WHERE name = ?');
  let pruned = 0;
  db.transaction(() => {
    for (const n of stale) {
      const info = del.run(n);
      pruned += info.changes;
    }
  })();

  setMeta('last_refresh:barttorvik', new Date().toISOString());
  setMeta('prev_season', String(PREV_SEASON));

  return { updated: count, pruned };
}
