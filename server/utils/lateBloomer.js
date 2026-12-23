import { getDb } from '../db.js';
import { zscore } from './zscore.js';

/**
 * Late-bloomer score:
 *   program_trend = avg over available seasons of
 *                   ((Feb+Mar adj_em avg) - (Nov+Dec adj_em avg))
 *   continuity    = min_ret_pct (zeroed out if coaching_change)
 *
 *   late_bloomer_score = 0.6 * z(program_trend) + 0.4 * z(continuity)
 *
 * Positive = improves late in the year; negative = fades late.
 */
export function computeLateBloomer() {
  const db = getDb();
  const teams = db
    .prepare(
      `SELECT id, name, min_ret_pct, coaching_change FROM teams`
    )
    .all();

  const splitsByTeam = new Map();
  const rows = db
    .prepare(
      `SELECT team_name, season, month, adj_em FROM monthly_splits
        WHERE adj_em IS NOT NULL`
    )
    .all();

  for (const r of rows) {
    if (!splitsByTeam.has(r.team_name)) splitsByTeam.set(r.team_name, []);
    splitsByTeam.get(r.team_name).push(r);
  }

  function trendFor(teamName) {
    const rows = splitsByTeam.get(teamName);
    if (!rows || rows.length === 0) return null;
    const bySeason = new Map();
    for (const r of rows) {
      if (!bySeason.has(r.season)) bySeason.set(r.season, []);
      bySeason.get(r.season).push(r);
    }
    const diffs = [];
    for (const seasonRows of bySeason.values()) {
      const early = seasonRows.filter((r) => r.month === 11 || r.month === 12);
      const late = seasonRows.filter((r) => r.month === 2 || r.month === 3);
      if (early.length === 0 || late.length === 0) continue;
      const avg = (arr) =>
        arr.reduce((s, r) => s + r.adj_em, 0) / arr.length;
      diffs.push(avg(late) - avg(early));
    }
    if (diffs.length === 0) return null;
    return diffs.reduce((s, v) => s + v, 0) / diffs.length;
  }

  const trends = teams.map((t) => trendFor(t.name));
  const continuities = teams.map((t) =>
    t.coaching_change
      ? 0
      : Number.isFinite(t.min_ret_pct)
      ? t.min_ret_pct
      : null
  );

  const zTrend = zscore(trends);
  const zCont = zscore(continuities);

  const update = db.prepare(
    `UPDATE teams SET late_bloomer_score = ? WHERE id = ?`
  );

  db.transaction(() => {
    teams.forEach((t, i) => {
      const hasTrend = trends[i] != null;
      const hasCont = continuities[i] != null;
      let score;
      if (hasTrend && hasCont) {
        score = 0.6 * zTrend[i] + 0.4 * zCont[i];
      } else if (hasTrend) {
        score = zTrend[i];
      } else if (hasCont) {
        score = zCont[i];
      } else {
        score = null;
      }
      update.run(score, t.id);
    });
  })();

  return { scored: teams.length };
}
