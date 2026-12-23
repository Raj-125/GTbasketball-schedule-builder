import { Router } from 'express';
import { getDb } from '../db.js';

export const teamsRouter = Router();

teamsRouter.get('/', (req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT *, COALESCE(net_rk, barthag_rk) AS rank FROM teams
        ORDER BY COALESCE(net_rk, barthag_rk, 9999), name`
    )
    .all();
  res.json(rows);
});

teamsRouter.get('/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    return res.status(400).json({ error: 'invalid id' });
  }
  const row = db
    .prepare(
      `SELECT *, COALESCE(net_rk, barthag_rk) AS rank FROM teams WHERE id = ?`
    )
    .get(id);
  if (!row) return res.status(404).json({ error: 'not found' });

  const splits = db
    .prepare(
      `SELECT season, month, adj_em, games FROM monthly_splits
        WHERE team_name = ?
        ORDER BY season, month`
    )
    .all(row.name);

  res.json({
    ...row,
    monthly_splits: splits,
  });
});
