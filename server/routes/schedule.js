import { Router } from 'express';
import { getDb } from '../db.js';

export const scheduleRouter = Router();

scheduleRouter.get('/', (req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT s.id, s.location, s.date, s.notes, s.created_at,
              t.id AS team_id, t.name AS team_name, t.conf,
              t.barthag_rk, t.adj_barthag_rk, t.net_rk,
              COALESCE(t.net_rk, t.barthag_rk) AS rank,
              t.q1_flag_prev, t.q1_flag_adjusted,
              t.travel_miles, t.barthag, t.city, t.state
         FROM schedule_games s
         JOIN teams t ON t.id = s.opponent_team_id
        ORDER BY s.created_at`
    )
    .all();
  res.json(rows);
});

scheduleRouter.post('/', (req, res) => {
  const db = getDb();
  const { opponent_team_id, location = 'home', date = null, notes = null } = req.body || {};

  const id = Number(opponent_team_id);
  if (!Number.isFinite(id)) {
    return res.status(400).json({ error: 'opponent_team_id required' });
  }
  if (!['home', 'away', 'neutral'].includes(location)) {
    return res.status(400).json({ error: 'invalid location' });
  }
  const team = db.prepare('SELECT id FROM teams WHERE id = ?').get(id);
  if (!team) return res.status(404).json({ error: 'team not found' });

  const exists = db
    .prepare('SELECT id FROM schedule_games WHERE opponent_team_id = ?')
    .get(id);
  if (exists) {
    return res.status(409).json({ error: 'already on schedule', id: exists.id });
  }

  const info = db
    .prepare(
      `INSERT INTO schedule_games (opponent_team_id, location, date, notes)
       VALUES (?, ?, ?, ?)`
    )
    .run(id, location, date, notes);

  res.status(201).json({ id: info.lastInsertRowid });
});

scheduleRouter.patch('/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const { location, date, notes } = req.body || {};
  if (location && !['home', 'away', 'neutral'].includes(location)) {
    return res.status(400).json({ error: 'invalid location' });
  }

  const row = db.prepare('SELECT * FROM schedule_games WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'not found' });

  db.prepare(
    `UPDATE schedule_games
        SET location = COALESCE(?, location),
            date = COALESCE(?, date),
            notes = COALESCE(?, notes)
      WHERE id = ?`
  ).run(location ?? null, date ?? null, notes ?? null, id);

  res.json({ ok: true });
});

scheduleRouter.delete('/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM schedule_games WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'not found' });
  res.json({ ok: true });
});
