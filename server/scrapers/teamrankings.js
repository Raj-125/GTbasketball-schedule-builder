import * as cheerio from 'cheerio';
import { getDb, setMeta } from '../db.js';

const UA = 'ncaab-schedule-builder/1.0 (Educational project)';

/**
 * Scrapes TeamRankings' win-trends page for both the `As Home Team` and
 * `As Away Team` situations, using the "Since 2003-04" range. Populates
 * `teams.home_win_pct` and `teams.away_win_pct` in a single pass.
 *
 * Page columns: Team | Win-Loss Record | Win % | MOV | ATS +/-
 * Example row: Georgia Tech | 253-133-0 | 65.5% | 6.6 | -0.7
 *
 * Name resolution order for each scraped row:
 *   1) TR_TO_CANONICAL alias map (exact match on the raw TeamRankings
 *      display name) - handles short forms like "UConn", "UMass", "N Iowa"
 *      that can't be algorithmically derived from our canonical names.
 *   2) normalize() lookup against the DB - handles near-matches that
 *      differ only in punctuation / casing / "saint" vs "st" / "state"
 *      vs "st.", etc.
 *
 * Unmatched TR rows are logged after the scrape so the alias map can be
 * iteratively extended without guessing.
 */
const URL_HOME =
  'https://www.teamrankings.com/ncaa-basketball/trend/win_trends/is_away?sc=is_home&range=yearly_since_2003_2004';
const URL_AWAY =
  'https://www.teamrankings.com/ncaa-basketball/trend/win_trends/is_away?sc=is_away&range=yearly_since_2003_2004';

// Keys: exact raw TeamRankings display name (as rendered in the Team column).
// Values: exact canonical name present in our `teams` table (sourced from
// the current barttorvik.com 2026 CSV).
const TR_TO_CANONICAL = new Map([
  // Acronym / short-name mismatches
  ['UConn', 'Connecticut'],
  ['UMass', 'Massachusetts'],
  ['FGCU', 'Florida Gulf Coast'],
  ['LIU', 'LIU'],
  ['IU Indy', 'IU Indy'],
  ['IU Indianapolis', 'IU Indy'],
  ['IUPUI', 'IU Indy'],
  // "C X" -> Central X
  ['C Arkansas', 'Central Arkansas'],
  ['C Connecticut', 'Central Connecticut'],
  ['C Michigan', 'Central Michigan'],
  // "E X" -> East / Eastern X
  ['E Carolina', 'East Carolina'],
  ['E Illinois', 'Eastern Illinois'],
  ['E Kentucky', 'Eastern Kentucky'],
  ['E Michigan', 'Eastern Michigan'],
  ['E Tennessee St', 'East Tennessee St.'],
  ['E Washington', 'Eastern Washington'],
  // "N X" -> North / Northern X (ambiguous, must be explicit)
  ['N Alabama', 'North Alabama'],
  ['N Arizona', 'Northern Arizona'],
  ['N Colorado', 'Northern Colorado'],
  ['N Dakota St', 'North Dakota St.'],
  ['N Florida', 'North Florida'],
  ['N Illinois', 'Northern Illinois'],
  ['N Iowa', 'Northern Iowa'],
  ['N Kentucky', 'Northern Kentucky'],
  ['N Texas', 'North Texas'],
  // "NC X" -> North Carolina X / UNC X
  ['NC A&T', 'North Carolina A&T'],
  ['NC Asheville', 'UNC Asheville'],
  ['NC Central', 'North Carolina Central'],
  ['NC Greensboro', 'UNC Greensboro'],
  ['NC Wilmington', 'UNC Wilmington'],
  // "S X" -> South / Southern X (ambiguous)
  ['S Alabama', 'South Alabama'],
  ['S Carolina St', 'South Carolina St.'],
  ['S Dakota St', 'South Dakota St.'],
  ['S Florida', 'South Florida'],
  ['S Illinois', 'Southern Illinois'],
  ['S Indiana', 'Southern Indiana'],
  ['S Utah', 'Southern Utah'],
  ['SC Upstate', 'USC Upstate'],
  // "SE X" -> Southeast / Southeastern X
  ['SE Louisiana', 'Southeastern Louisiana'],
  ['SE Missouri St', 'Southeast Missouri St.'],
  // "W X" -> West / Western X
  ['W Carolina', 'Western Carolina'],
  ['W Illinois', 'Western Illinois'],
  ['W Kentucky', 'Western Kentucky'],
  ['W Michigan', 'Western Michigan'],
  ['W Virginia', 'West Virginia'],
  // "NW X" -> Northwestern X
  ['NW State', 'Northwestern St.'],
  ['NW St', 'Northwestern St.'],
  // First-initial abbreviations
  ['J Madison', 'James Madison'],
  ['F Dickinson', 'Fairleigh Dickinson'],
  ['G Washington', 'George Washington'],
  ['Hou Christian', 'Houston Christian'],
  ['Abl Christian', 'Abilene Christian'],
  // Truncated names
  ['Middle Tenn', 'Middle Tennessee'],
  ['Miss Valley St', 'Mississippi Valley St.'],
  ['Tenn Tech', 'Tennessee Tech'],
  ['Texas A&M-CC', 'Texas A&M Corpus Chris'],
  ['Texas A&M Corpus', 'Texas A&M Corpus Chris'],
  ['Texas A&M-Comm', 'Texas A&M Commerce'],
  ['Texas So', 'Texas Southern'],
  ['AR-Pine Bluff', 'Arkansas Pine Bluff'],
  ['Ark Pine Bluff', 'Arkansas Pine Bluff'],
  ['Loyola Chi', 'Loyola Chicago'],
  ['Loyola Mymt', 'Loyola Marymount'],
  ['Loyola Marymt', 'Loyola Marymount'],
  ['Mt St Mary\'s', 'Mount St. Mary\'s'],
  ['Mt St Marys', 'Mount St. Mary\'s'],
  ['SF Austin', 'Stephen F. Austin'],
  ['Stephen F Austin', 'Stephen F. Austin'],
  ['SIU Edward', 'SIU Edwardsville'],
  ['McNeese', 'McNeese St.'],
  // "UT X" -> Tennessee / UT X
  ['UT Martin', 'Tennessee Martin'],
  ['UT Rio Grande', 'UT Rio Grande Valley'],
  ['UT Rio GV', 'UT Rio Grande Valley'],
  // Fort Wayne - Barttorvik now canonicalizes as "Purdue Fort Wayne"
  ['Purdue FW', 'Purdue Fort Wayne'],
  ['Purdue Fort Wayne', 'Purdue Fort Wayne'],
  ['Fort Wayne', 'Purdue Fort Wayne'],
  // Louisiana programs - TR sometimes uses "UL Lafayette" / "UL Monroe"
  ['UL Lafayette', 'Louisiana'],
  ['UL Monroe', 'Louisiana Monroe'],
  ['Louisiana', 'Louisiana'],
  ['Louisiana Lafayette', 'Louisiana'],
  // Other short forms that may appear
  ['Omaha', 'Nebraska Omaha'],
  ['LA Tech', 'Louisiana Tech'],
  ['Kent', 'Kent St.'],
  ['Charleston', 'Charleston'],
  ['Col of Charleston', 'Charleston'],
  ['College of Charleston', 'Charleston'],
  // Miami state suffixes
  ['Miami (FL)', 'Miami FL'],
  ['Miami (OH)', 'Miami OH'],
  ['Miami Fla', 'Miami FL'],
  ['Miami Ohio', 'Miami OH'],
  // Illinois Chicago
  ['Ill Chicago', 'Illinois Chicago'],
  ['UIC', 'Illinois Chicago'],
  // Long Beach
  ['LB State', 'Long Beach St.'],
  ['Long Beach', 'Long Beach St.'],
  // "LIU" alternate form
  ['Long Island', 'LIU Brooklyn'],
  ['Long Island U', 'LIU Brooklyn'],
  // Additional aliases surfaced by the unmatched log
  ['Sam Houston', 'Sam Houston St.'],
  ['UCSB', 'UC Santa Barbara'],
  ['UCSD', 'UC San Diego'],
  ['NC State', 'N.C. State'],
  ['Miami', 'Miami FL'],
  ['Nicholls', 'Nicholls St.'],
  ['Georgia So', 'Georgia Southern'],
  ['Coastal Car', 'Coastal Carolina'],
  ['App State', 'Appalachian St.'],
  ['App St', 'Appalachian St.'],
  ['Appalachian State', 'Appalachian St.'],
  ['Prairie View', 'Prairie View A&M'],
  ['Bethune', 'Bethune Cookman'],
  ['Bethune-Cook', 'Bethune Cookman'],
  ['Boston U', 'Boston University'],
  ['CS Fullerton', 'Cal St. Fullerton'],
  ['CS Bakersfield', 'Cal St. Bakersfield'],
  ['CS Northridge', 'Cal St. Northridge'],
  ['Cal St Fullerton', 'Cal St. Fullerton'],
  ['Cal St Bakersfield', 'Cal St. Bakersfield'],
  ['Cal St Northridge', 'Cal St. Northridge'],
  ['Charleston So', 'Charleston Southern'],
  ['Detroit Mercy', 'Detroit Mercy'],
  ['Detroit', 'Detroit Mercy'],
  ['Kansas City', 'UMKC'],
  ['Florida Intl', 'FIU'],
  ['Grambling', 'Grambling St.'],
  ['Maryland ES', 'Maryland Eastern Shore'],
  ['Maryland E Shore', 'Maryland Eastern Shore'],
  // Texas A&M Commerce rebranded to East Texas A&M in 2024-25
  ['E Texas A&M', 'East Texas A&M'],
  ['East Texas A&M', 'East Texas A&M'],
  ['Texas A&M Commerce', 'East Texas A&M'],
  ['Texas A&M-Commerce', 'East Texas A&M'],
  // St. Francis PA rebranded to "Saint Francis" (standalone) on Barttorvik
  ['St Francis PA', 'Saint Francis'],
  ['St. Francis PA', 'Saint Francis'],
  ['Saint Francis PA', 'Saint Francis'],
  // West Georgia promoted to D1 for 2024-25
  ['W Georgia', 'West Georgia'],
]);

function normalize(s) {
  return String(s)
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/saint\b/g, 'st')
    .replace(/state\b/g, 'st')
    .replace(/university/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Fetches a TeamRankings win-trends page and returns parsed rows
 * `[{ rawName, pct }, ...]`. Returns `{ rows, error }` - if `error` is
 * set, `rows` is empty.
 */
async function fetchWinPctRows(url) {
  let html;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) return { rows: [], error: `HTTP ${res.status}` };
    html = await res.text();
  } catch (err) {
    return { rows: [], error: `fetch: ${err.message}` };
  }

  const $ = cheerio.load(html);
  const headerTexts = $('table thead th')
    .toArray()
    .map((el) => $(el).text().trim().toLowerCase());
  const teamCol = headerTexts.findIndex((h) => h.includes('team'));
  const pctCol = headerTexts.findIndex(
    (h) => h.includes('win %') || h.includes('win pct') || h === 'win %'
  );
  if (teamCol < 0 || pctCol < 0) {
    return { rows: [], error: 'columns not found' };
  }

  const rows = [];
  $('table tbody tr').each((_, tr) => {
    const tds = $(tr).find('td');
    if (tds.length === 0) return;
    const rawName = $(tds[teamCol]).text().trim();
    const pctText = $(tds[pctCol]).text().replace('%', '').trim();
    const pct = Number(pctText);
    if (!rawName || !Number.isFinite(pct)) return;
    rows.push({ rawName, pct });
  });
  return { rows };
}

export async function scrape() {
  const [homeResult, awayResult] = await Promise.all([
    fetchWinPctRows(URL_HOME),
    fetchWinPctRows(URL_AWAY),
  ]);

  if (homeResult.error && awayResult.error) {
    return {
      updated: 0,
      error: `teamrankings home: ${homeResult.error}; away: ${awayResult.error}`,
    };
  }

  const db = getDb();
  const names = db.prepare('SELECT name FROM teams').all().map((r) => r.name);
  const nameSet = new Set(names);
  const normLookup = new Map(names.map((n) => [normalize(n), n]));

  function resolveCanonical(rawName) {
    const alias = TR_TO_CANONICAL.get(rawName);
    if (alias && nameSet.has(alias)) return alias;
    return normLookup.get(normalize(rawName)) || null;
  }

  // Collapse both situations into canonical -> pct maps so we can UPDATE once.
  const homeByName = new Map();
  const awayByName = new Map();
  const unmatchedHome = [];
  const unmatchedAway = [];

  for (const { rawName, pct } of homeResult.rows) {
    const canonical = resolveCanonical(rawName);
    if (!canonical) unmatchedHome.push(rawName);
    else homeByName.set(canonical, pct);
  }
  for (const { rawName, pct } of awayResult.rows) {
    const canonical = resolveCanonical(rawName);
    if (!canonical) unmatchedAway.push(rawName);
    else awayByName.set(canonical, pct);
  }

  const touched = new Set([...homeByName.keys(), ...awayByName.keys()]);
  const updateHome = db.prepare(
    `UPDATE teams SET home_win_pct = ? WHERE name = ?`
  );
  const updateAway = db.prepare(
    `UPDATE teams SET away_win_pct = ? WHERE name = ?`
  );

  let homeCount = 0;
  let awayCount = 0;
  db.transaction(() => {
    for (const name of touched) {
      if (homeByName.has(name)) {
        const info = updateHome.run(homeByName.get(name), name);
        if (info.changes > 0) homeCount++;
      }
      if (awayByName.has(name)) {
        const info = updateAway.run(awayByName.get(name), name);
        if (info.changes > 0) awayCount++;
      }
    }
  })();

  if (unmatchedHome.length) {
    console.warn(
      `[teamrankings] ${unmatchedHome.length} unmatched home rows:`,
      unmatchedHome.slice(0, 50).join(', ')
    );
  }
  if (unmatchedAway.length) {
    console.warn(
      `[teamrankings] ${unmatchedAway.length} unmatched away rows:`,
      unmatchedAway.slice(0, 50).join(', ')
    );
  }

  const stillMissing = db
    .prepare(
      `SELECT name FROM teams
        WHERE home_win_pct IS NULL OR away_win_pct IS NULL
        ORDER BY name`
    )
    .all()
    .map((r) => r.name);
  if (stillMissing.length) {
    console.warn(
      `[teamrankings] ${stillMissing.length} DB teams missing home or away %:`,
      stillMissing.slice(0, 50).join(', ')
    );
  }

  setMeta('last_refresh:teamrankings', new Date().toISOString());
  return {
    updated: touched.size,
    home: homeCount,
    away: awayCount,
    unmatched: unmatchedHome.length + unmatchedAway.length,
    missing: stillMissing.length,
  };
}
