import { parse } from 'csv-parse/sync';
import { getDb, setMeta } from '../db.js';
import { HISTORY_SEASONS } from '../config.js';

const UA = 'ncaab-schedule-builder/1.0';

const GAME_FACTORS_CSV = (year) =>
  `https://raw.githubusercontent.com/andreweatherman/toRvik-data/main/game_factors/game_factors_${year}.csv`;

/**
 * Reads per-game adj_o/adj_d CSVs for each season in HISTORY_SEASONS and
 * aggregates to {team, season, month}: monthly avg adjusted efficiency
 * margin (adj_o - adj_d) and games count.
 *
 * These monthly splits feed the late-bloomer score.
 */
export async function scrape() {
  const db = getDb();
  const upsert = db.prepare(
    `INSERT INTO monthly_splits (team_name, season, month, adj_em, games)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (team_name, season, month) DO UPDATE SET
       adj_em = excluded.adj_em,
       games  = excluded.games`
  );

  let total = 0;
  const errors = [];

  for (const season of HISTORY_SEASONS) {
    const url = GAME_FACTORS_CSV(season);
    let csv;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!res.ok) {
        errors.push(`${season}: HTTP ${res.status}`);
        continue;
      }
      csv = await res.text();
    } catch (err) {
      errors.push(`${season}: ${err.message}`);
      continue;
    }

    const rows = parse(csv, {
      columns: true,
      skip_empty_lines: true,
      relax_column_count: true,
    });

    // Accumulate per {team, month}: sum adj_em, count games.
    const buckets = new Map();
    for (const r of rows) {
      const team = (r.team || '').trim();
      const dateStr = r.date;
      const adjO = Number(r.adj_o);
      const adjD = Number(r.adj_d);
      if (!team || !dateStr || !Number.isFinite(adjO) || !Number.isFinite(adjD))
        continue;

      const month = Number(dateStr.slice(5, 7));
      if (!Number.isFinite(month)) continue;

      const key = `${team}|${month}`;
      if (!buckets.has(key)) buckets.set(key, { sum: 0, n: 0 });
      const b = buckets.get(key);
      b.sum += adjO - adjD;
      b.n += 1;
    }

    db.transaction(() => {
      for (const [key, { sum, n }] of buckets) {
        const [team, monthStr] = key.split('|');
        const month = Number(monthStr);
        const avg = sum / n;
        upsert.run(team, season, month, avg, n);
        total++;
      }
    })();
  }

  setMeta('last_refresh:history', new Date().toISOString());
  return {
    updated: total,
    error: errors.length ? errors.slice(0, 5).join('; ') : undefined,
  };
}
