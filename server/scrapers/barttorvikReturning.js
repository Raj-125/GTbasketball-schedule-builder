import { parse } from 'csv-parse/sync';
import { getDb, setMeta } from '../db.js';
import { PREV_SEASON } from '../config.js';

const UA = 'ncaab-schedule-builder/1.0';

const ROSTER_CSV = (year) =>
  `https://raw.githubusercontent.com/andreweatherman/toRvik-data/main/roster/roster_${year}.csv`;

// Class weights for experience metric (lower = younger team).
const CLASS_WEIGHT = { Fr: 1, So: 2, Jr: 3, Sr: 4, Gr: 5 };
// Players who exhaust eligibility and do NOT return next season.
const DEPARTING = new Set(['Sr', 'Gr']);

/**
 * Uses the per-player roster CSV to compute team-level:
 *   experience     = average class weight (1..5)
 *   min_ret_pct    = % of players NOT in their last year (equal-weight proxy
 *                    for returning minutes, since true minutes are behind
 *                    Barttorvik's JS challenge and this repo's only detailed
 *                    player files are in parquet)
 *   eff_ret_pct    = same proxy
 *
 * This is a simpler signal than Torvik's official returning %, but it
 * preserves the direction and relative ordering across teams.
 */
export async function scrape() {
  const year = PREV_SEASON;
  const url = ROSTER_CSV(year);

  let csv;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) return { updated: 0, error: `roster: HTTP ${res.status}` };
    csv = await res.text();
  } catch (err) {
    return { updated: 0, error: `roster fetch: ${err.message}` };
  }

  const rows = parse(csv, {
    columns: true,
    skip_empty_lines: true,
    relax_column_count: true,
  });

  const byTeam = new Map();
  for (const r of rows) {
    const team = (r.team || '').trim();
    if (!team) continue;
    const cls = (r.exp || '').trim();
    if (!byTeam.has(team)) byTeam.set(team, []);
    byTeam.get(team).push(cls);
  }

  const db = getDb();
  const update = db.prepare(
    `UPDATE teams SET experience = ?, min_ret_pct = ?, eff_ret_pct = ? WHERE name = ?`
  );

  let count = 0;
  db.transaction(() => {
    for (const [team, classes] of byTeam) {
      const weights = classes
        .map((c) => CLASS_WEIGHT[c])
        .filter((w) => w != null);
      if (weights.length === 0) continue;

      const experience =
        weights.reduce((s, w) => s + w, 0) / weights.length;
      const returningCount = classes.filter(
        (c) => c && !DEPARTING.has(c)
      ).length;
      const retPct = (returningCount / classes.length) * 100;

      const info = update.run(experience, retPct, retPct, team);
      if (info.changes > 0) count++;
    }
  })();

  setMeta('last_refresh:returning', new Date().toISOString());
  return { updated: count };
}
