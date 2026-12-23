import { getDb } from '../db.js';

/**
 * Post-processor that computes the "adjusted" Q1 flag using:
 *   adj_barthag = barthag * (0.5 + 0.5 * min_ret_pct / 100)
 *   if coaching_change: adj_barthag *= 0.90
 * Then re-ranks all teams and flags the top 98.
 *
 * Falls back to raw barthag when min_ret_pct is missing, so teams without
 * returning-production data still get placed in the ranking.
 */
export function computeAdjustedQ1() {
  const db = getDb();
  const teams = db
    .prepare(
      `SELECT id, name, barthag, min_ret_pct, coaching_change
         FROM teams
        WHERE barthag IS NOT NULL`
    )
    .all();

  const scored = teams.map((t) => {
    const retPct = Number.isFinite(t.min_ret_pct) ? t.min_ret_pct : null;
    const continuity = retPct != null ? 0.5 + 0.5 * (retPct / 100) : 0.75;
    let adj = t.barthag * continuity;
    if (t.coaching_change) adj *= 0.9;
    return { id: t.id, adj_barthag: adj };
  });

  scored.sort((a, b) => b.adj_barthag - a.adj_barthag);

  const update = db.prepare(
    `UPDATE teams SET adj_barthag = ?, adj_barthag_rk = ?, q1_flag_adjusted = ? WHERE id = ?`
  );

  db.transaction(() => {
    scored.forEach((row, i) => {
      const rk = i + 1;
      update.run(row.adj_barthag, rk, rk <= 98 ? 1 : 0, row.id);
    });
  })();

  return { ranked: scored.length };
}
