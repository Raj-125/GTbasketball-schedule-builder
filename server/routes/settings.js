import { Router } from 'express';
import { getAllMeta } from '../db.js';
import { HOME_TEAM, PREV_SEASON } from '../config.js';

export const settingsRouter = Router();

settingsRouter.get('/', (req, res) => {
  res.json({
    home_team: HOME_TEAM,
    prev_season: PREV_SEASON,
    meta: getAllMeta(),
  });
});
