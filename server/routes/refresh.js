import { Router } from 'express';
import { getAllMeta, setMeta } from '../db.js';
import { scrape as scrapeBarttorvik } from '../scrapers/barttorvik.js';
import { scrape as scrapeReturning } from '../scrapers/barttorvikReturning.js';
import { scrape as scrapeHistory } from '../scrapers/barttorvikHistory.js';
import { scrape as scrapeHoopdirt } from '../scrapers/hoopdirt.js';
import { scrape as scrapeTR } from '../scrapers/teamrankings.js';
import { scrape as scrapeEvanMiya } from '../scrapers/evanmiya.js';
import { scrape as scrapeNet } from '../scrapers/net.js';
import { computeAdjustedQ1 } from '../utils/q1Adjusted.js';
import { computeLateBloomer } from '../utils/lateBloomer.js';

export const refreshRouter = Router();

let refreshing = false;
let lastResult = null;

async function runAll() {
  const results = {};

  // Barttorvik ratings must run first so team rows exist for the others to
  // update.
  results.barttorvik = await safeRun(scrapeBarttorvik);

  // Remaining scrapers can run in parallel.
  const [returning, history, hoopdirt, teamrankings, evanmiya, net] = await Promise.all([
    safeRun(scrapeReturning),
    safeRun(scrapeHistory),
    safeRun(scrapeHoopdirt),
    safeRun(scrapeTR),
    safeRun(scrapeEvanMiya),
    safeRun(scrapeNet),
  ]);

  results.returning = returning;
  results.history = history;
  results.hoopdirt = hoopdirt;
  results.teamrankings = teamrankings;
  results.evanmiya = evanmiya;
  results.net = net;

  // Post-processing: requires Barttorvik + returning + hoopdirt to be
  // populated (others degrade gracefully).
  try {
    results.q1_adjusted = computeAdjustedQ1();
  } catch (err) {
    results.q1_adjusted = { error: err.message };
  }
  try {
    results.late_bloomer = computeLateBloomer();
  } catch (err) {
    results.late_bloomer = { error: err.message };
  }

  setMeta('last_refresh:any', new Date().toISOString());
  return results;
}

async function safeRun(fn) {
  try {
    return await fn();
  } catch (err) {
    return { updated: 0, error: err.message };
  }
}

refreshRouter.post('/', async (req, res) => {
  if (refreshing) {
    return res.status(409).json({ error: 'refresh already in progress' });
  }
  refreshing = true;
  try {
    const result = await runAll();
    lastResult = { ...result, finishedAt: new Date().toISOString() };
    res.json({ ok: true, ...lastResult });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  } finally {
    refreshing = false;
  }
});

refreshRouter.get('/status', (req, res) => {
  res.json({
    refreshing,
    lastResult,
    meta: getAllMeta(),
  });
});
