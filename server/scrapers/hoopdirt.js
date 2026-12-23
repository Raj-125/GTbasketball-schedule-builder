import * as cheerio from 'cheerio';
import { getDb, setMeta } from '../db.js';

const UA = 'ncaab-schedule-builder/1.0 (Educational project)';

/**
 * Scrapes HoopDirt's coaching-changes list and sets the `coaching_change`
 * flag (plus new_coach_name, coach_change_date) on matching teams.
 *
 * HoopDirt structure varies; we try a couple of likely URLs and parse
 * generically. Failure mode: returns { updated: 0, error }.
 */
const CANDIDATE_URLS = [
  'https://hoopdirt.com/coaching-carousel/',
  'https://hoopdirt.com/category/coaching-changes/',
  'https://hoopdirt.com/',
];

export async function scrape() {
  const db = getDb();
  const existing = db.prepare('SELECT name FROM teams').all().map((r) => r.name);
  const lookup = new Map(existing.map((n) => [n.toLowerCase(), n]));

  // First clear stale flags so we start from a fresh cycle each refresh.
  db.prepare(
    `UPDATE teams SET coaching_change = 0, new_coach_name = NULL, coach_change_date = NULL`
  ).run();

  let html = null;
  let lastError = null;
  for (const url of CANDIDATE_URLS) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (res.ok) {
        html = await res.text();
        break;
      }
      lastError = `HTTP ${res.status} @ ${url}`;
    } catch (err) {
      lastError = `${err.message} @ ${url}`;
    }
  }
  if (!html) {
    return { updated: 0, error: `hoopdirt: ${lastError ?? 'unreachable'}` };
  }

  const $ = cheerio.load(html);
  const textBlobs = [];
  $('article, .entry-content, .post, li').each((_, el) => {
    const t = $(el).text();
    if (t && t.length < 4000) textBlobs.push(t);
  });
  if (textBlobs.length === 0) textBlobs.push($('body').text());

  const update = db.prepare(
    `UPDATE teams SET coaching_change = 1, new_coach_name = ?, coach_change_date = ? WHERE name = ?`
  );

  // Heuristic: look for patterns like "<School> hires <Name>" or
  // "<School> names <Name>". Match team names case-insensitively.
  let count = 0;
  const flagged = new Set();
  const hirePattern =
    /(?:hires|names|introduces|announces|taps|promotes|welcomes|lands)\s+([A-Z][\w.\-' ]+?)(?:\s+as|\s+to|\s+new|\.|,|\n)/i;

  for (const blob of textBlobs) {
    for (const [lower, canonical] of lookup.entries()) {
      if (flagged.has(canonical)) continue;
      const idx = blob.toLowerCase().indexOf(lower);
      if (idx < 0) continue;
      // Need a hire-related verb near the team name
      const window = blob.slice(idx, idx + 300);
      const m = window.match(hirePattern);
      const coach = m ? m[1].trim() : null;
      const dateMatch = blob.match(
        /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s*\d{4}\b/
      );
      const date = dateMatch ? dateMatch[0] : null;

      update.run(coach, date, canonical);
      flagged.add(canonical);
      count++;
    }
  }

  setMeta('last_refresh:hoopdirt', new Date().toISOString());
  return { updated: count };
}
