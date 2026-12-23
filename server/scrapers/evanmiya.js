import * as cheerio from 'cheerio';
import { getDb, setMeta } from '../db.js';

const UA = 'ncaab-schedule-builder/1.0 (Educational project)';

/**
 * Scrapes transfer-portal counts from EvanMiya's transfer-portal page.
 *
 * EvanMiya is a React SPA; the HTML may not contain the data directly.
 * We try a couple of candidate URLs and fall back silently on failure
 * (transfers are a secondary/informational signal).
 */
const CANDIDATE_URLS = [
  'https://evanmiya.com/?show=transfer_portal',
  'https://evanmiya.com/api/transfer-portal',
  'https://evanmiya.com/transfer_portal',
];

function normalize(s) {
  return String(s)
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/saint\b/g, 'st')
    .replace(/state\b/g, 'st')
    .replace(/[^a-z0-9]/g, '');
}

export async function scrape() {
  const db = getDb();

  const names = db.prepare('SELECT name FROM teams').all().map((r) => r.name);
  if (names.length === 0) {
    return { updated: 0, error: 'evanmiya: no teams in DB yet (run Barttorvik first)' };
  }
  const lookup = new Map(names.map((n) => [normalize(n), n]));

  let body = null;
  let lastError = null;
  for (const url of CANDIDATE_URLS) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!res.ok) {
        lastError = `HTTP ${res.status} @ ${url}`;
        continue;
      }
      body = await res.text();
      break;
    } catch (err) {
      lastError = `${err.message} @ ${url}`;
    }
  }

  if (!body) {
    return { updated: 0, error: `evanmiya: ${lastError ?? 'unreachable'}` };
  }

  // Count transfers by mentions of each team in the HTML/JSON blob.
  // This is intentionally a heuristic since the site is JS-rendered.
  const inCounts = new Map();
  const outCounts = new Map();

  // Try JSON path first
  try {
    const parsed = JSON.parse(body);
    if (Array.isArray(parsed)) {
      for (const row of parsed) {
        const from = lookup.get(normalize(row?.from_team ?? row?.previous_team ?? ''));
        const to = lookup.get(normalize(row?.to_team ?? row?.new_team ?? row?.committed_team ?? ''));
        if (from) outCounts.set(from, (outCounts.get(from) || 0) + 1);
        if (to) inCounts.set(to, (inCounts.get(to) || 0) + 1);
      }
    }
  } catch {
    // Not JSON — try HTML table parse
    const $ = cheerio.load(body);
    $('table tbody tr').each((_, tr) => {
      const tds = $(tr).find('td').toArray().map((el) => $(el).text().trim());
      if (tds.length < 3) return;
      const fromCanon = findTeam(tds, lookup);
      if (fromCanon) {
        // Without clearer structure we can't reliably split in/out; skip.
      }
    });
  }

  if (inCounts.size === 0 && outCounts.size === 0) {
    return {
      updated: 0,
      error:
        'evanmiya: data is client-rendered or shape changed — transfers unavailable (informational only)',
    };
  }

  const update = db.prepare(
    `UPDATE teams SET transfers_in = ?, transfers_out = ? WHERE name = ?`
  );

  let count = 0;
  db.transaction(() => {
    const allNames = new Set([...inCounts.keys(), ...outCounts.keys()]);
    for (const name of allNames) {
      const info = update.run(
        inCounts.get(name) || 0,
        outCounts.get(name) || 0,
        name
      );
      if (info.changes > 0) count++;
    }
  })();

  setMeta('last_refresh:evanmiya', new Date().toISOString());
  return { updated: count };
}

function findTeam(cells, lookup) {
  for (const c of cells) {
    const canon = lookup.get(normalize(c));
    if (canon) return canon;
  }
  return null;
}
